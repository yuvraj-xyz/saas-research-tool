const express = require('express');
const { generateOptimizedResume } = require('../services/claude');

const router = express.Router();

router.post('/', async (req, res, next) => {
  try {
    const { resumeText, jd, mismatches, links } = req.body || {};
    if (!resumeText || !jd) {
      return res.status(400).json({ error: 'resumeText and jd are required.' });
    }

    const apiKey = req.headers['x-anthropic-key'] || process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return res.status(401).json({ error: 'Anthropic API key is required. Enter it in the setup screen.' });
    }

    const resume = await generateOptimizedResume({
      resumeText,
      jd,
      mismatches: Array.isArray(mismatches) ? mismatches : [],
      links: Array.isArray(links) ? links : [],
      apiKey
    });
    res.json({ resume });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
