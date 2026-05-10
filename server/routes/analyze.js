const express = require('express');
const multer = require('multer');
const { extractResume } = require('../services/parser');
const { analyzeResume } = require('../services/claude');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const name = (file.originalname || '').toLowerCase();
    if (name.endsWith('.pdf') || name.endsWith('.docx')) return cb(null, true);
    cb(new Error('Only .pdf and .docx files are supported.'));
  }
});

router.post('/', upload.single('resume'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Resume file is required.' });
    }
    const jd = (req.body.jd || '').trim();
    if (!jd) {
      return res.status(400).json({ error: 'Job description is required.' });
    }

    const apiKey = req.headers['x-anthropic-key'] || process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return res.status(401).json({ error: 'Anthropic API key is required. Enter it in the setup screen.' });
    }

    const { text: resumeText, links } = await extractResume(req.file.buffer, req.file.originalname);
    if (!resumeText || resumeText.length < 50) {
      return res.status(400).json({
        error: 'Could not extract enough text from the resume. Try a different file.'
      });
    }

    const analysis = await analyzeResume({ resumeText, jd, links, apiKey });

    res.json({ resumeText, jd, links, analysis });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
