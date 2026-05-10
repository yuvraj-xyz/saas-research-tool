const express = require('express');
const { buildDocx, buildPdf } = require('../services/fileGenerator');

const router = express.Router();

function safeFilename(name) {
  const base = (name || 'resume').toString().trim().replace(/[^A-Za-z0-9-_ ]/g, '').replace(/\s+/g, '_');
  return base || 'resume';
}

router.post('/docx', async (req, res, next) => {
  try {
    const { resume } = req.body || {};
    if (!resume) return res.status(400).json({ error: 'resume payload required.' });
    const buffer = await buildDocx(resume);
    const filename = `${safeFilename(resume.name)}_Optimized.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.post('/pdf', async (req, res, next) => {
  try {
    const { resume } = req.body || {};
    if (!resume) return res.status(400).json({ error: 'resume payload required.' });
    const buffer = await buildPdf(resume);
    const filename = `${safeFilename(resume.name)}_Optimized.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
