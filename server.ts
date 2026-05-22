import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { YoutubeTranscript } from "youtube-transcript";

function getYoutubeId(url: string): string | null {
  const regExp = /^.*(?:(?:youtu\.be\/|v\/|vi\/|u\/\w\/|embed\/|shorts\/)|(?:(?:watch)?\?v(?:i)?=|\&v(?:i)?=))([^#\&\?]*).*/;
  const match = url.match(regExp);
  return (match && match[1] && match[1].length === 11) ? match[1] : null;
}

async function fetchYoutubeMetadata(videoId: string) {
  let title = "YouTube Video";
  let description = "";
  try {
    // 1. Try oembed first for quick title
    const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
    const response = await fetch(oembedUrl);
    if (response.ok) {
      const data = await response.json();
      title = data.title || title;
    }
  } catch (e) {
    console.warn("Could not fetch YouTube title from oembed", e);
  }

  try {
    // 2. Fetch the actual watch page for description
    const pageUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const res = await fetch(pageUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9"
      }
    });
    if (res.ok) {
      const html = await res.text();
      // Parse description
      const descMatch = html.match(/<meta name="description" content="(.*?)">/i) || 
                        html.match(/<meta property="og:description" content="(.*?)">/i);
      if (descMatch && descMatch[1]) {
        description = descMatch[1]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'");
      }
      
      // If title is still default, find title on page
      if (title === "YouTube Video") {
        const titleMatch = html.match(/<title>(.*?)<\/title>/i) ||
                           html.match(/<meta name="title" content="(.*?)">/i);
        if (titleMatch && titleMatch[1]) {
          title = titleMatch[1].replace(" - YouTube", "").trim();
        }
      }
    }
  } catch (err) {
    console.warn("Failed to fetch youtube page for description:", err);
  }

  return { title, description };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route to fetch YouTube Transcript
  app.post("/api/youtube-transcript", async (req, res) => {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ error: "YouTube URL is required" });
    }

    try {
      const videoId = getYoutubeId(url);
      if (!videoId) {
        return res.status(400).json({ error: "Invalid YouTube URL format. Could not extract video ID." });
      }

      console.log(`Fetching transcript for YouTube Video ID: ${videoId}`);
      const { title, description } = await fetchYoutubeMetadata(videoId);
      
      let fullTranscript = "";
      let isFallback = false;
      let fallbackReason = "";

      try {
        const transcriptItems = await YoutubeTranscript.fetchTranscript(videoId);
        fullTranscript = transcriptItems
          .map(item => item.text)
          .join(" ")
          // Replace HTML entities if any
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'");
      } catch (err: any) {
        console.warn(`Could not load transcripts for video ${videoId}. Using metadata fallback.`, err);
        isFallback = true;
        fallbackReason = err?.message || String(err);
        
        // Formulate a robust transcript fallback template so Gemini knows what to translate/summarize
        fullTranscript = `[NOTICE: This YouTube video does not have subtitle captions enabled. The following is an AI-generated overview based on the video metadata.]\n\nVideo Title: ${title}\nVideo Description: ${description || "(No description provided)"}`;
      }

      res.json({
        success: true,
        videoId,
        title,
        description,
        transcript: fullTranscript,
        fallback: isFallback,
        fallbackReason
      });
    } catch (err: any) {
      console.error("Error for url:", url, err);
      res.status(500).json({
        error: "Subtitles or transcript could not be loaded for this YouTube video.",
        details: err?.message || String(err)
      });
    }
  });

  // Vite middleware for development or serving built assets
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
