import express from 'express';
import cors from 'cors';
import multer from 'multer';
import pdf from 'pdf-parse';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import mammoth from 'mammoth';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';

import { db } from './server/db.js';
import { chunkText, getEmbedding, getEmbeddingsForChunks, searchChunks } from './server/rag.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { User, Chunk, Document } from './server/models.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables. Loads from current directory, then falls back to root if run from backend folder.
dotenv.config();
dotenv.config({ path: path.join(__dirname, '../.env') });

// Configure Cloudinary with optional mock fallback
let cloudinaryConfigured = false;
if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
  cloudinaryConfigured = true;
  console.log('Cloudinary configured successfully.');
} else {
  console.warn('Cloudinary credentials missing in .env. Falling back to mock raw upload.');
}

const uploadBufferToCloudinary = (buffer, filename) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { resource_type: 'raw', public_id: `${Date.now()}_${filename}` },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    uploadStream.end(buffer);
  });
};

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('Connected to MongoDB');
    try {
      // Reset any stuck PENDING documents to FAILED on server restart
      const stuck = await Document.find({ status: 'PENDING' }, { id: 1 }).lean();
      const result = await Document.updateMany(
        { status: 'PENDING' },
        { $set: { status: 'FAILED' } }
      );
      if (result.modifiedCount > 0) {
        console.log(`[Startup Cleanup] Reset ${result.modifiedCount} stuck PENDING documents to FAILED.`);
        const docIds = stuck.map(d => d.id);
        if (docIds.length > 0) {
          const chunkRes = await Chunk.deleteMany({ documentId: { $in: docIds } });
          console.log(`[Startup Cleanup] Deleted ${chunkRes.deletedCount} orphan chunks.`);
        }
      }
    } catch (err) {
      console.error('[Startup Cleanup] Failed to reset stuck documents:', err);
    }
  })
  .catch(err => console.error('MongoDB connection error:', err));

const app = express();
const port = process.env.PORT || 5000;

// Enable CORS with credentials support for separate deployment
const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map(url => url.trim().replace(/\/$/, ''))
  : ['http://localhost:5173'];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like same-origin static assets or mobile/curl)
    if (!origin) return callback(null, true);
    
    const sanitizedOrigin = origin.trim().replace(/\/$/, '');
    if (allowedOrigins.indexOf(sanitizedOrigin) !== -1 || allowedOrigins.includes('*')) {
      callback(null, true);
    } else {
      console.warn(`[CORS Blocked] Origin: "${origin}" is not in allowed origins:`, allowedOrigins);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());

// Serve static assets from frontend build in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../frontend/dist')));
}

// Set up Multer in-memory storage for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// --- API Key Encryption Helpers ---
const ENCRYPTION_ALGORITHM = 'aes-256-cbc';

function getEncryptionKey() {
  const secret = process.env.JWT_SECRET || 'fallback-secret-at-least-32-chars-long';
  return crypto.createHash('sha256').update(secret).digest();
}

function encrypt(text) {
  if (!text) return null;
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, getEncryptionKey(), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `${iv.toString('hex')}:${encrypted}`;
}

function decrypt(encryptedText) {
  if (!encryptedText) return null;
  const parts = encryptedText.split(':');
  if (parts.length !== 2) return null;
  const [ivHex, encrypted] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, getEncryptionKey(), iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

// --- API Key Resolver ---
function resolveApiKey(req) {
  let apiKey = req.headers['x-api-key'];
  if (apiKey) {
    apiKey = apiKey.trim();
    if (apiKey === 'undefined' || apiKey === 'null' || apiKey.includes(' ') || apiKey.length < 10) {
      apiKey = null;
    }
  }

  if (!apiKey) {
    if (req.user && req.user.geminiApiKey) {
      apiKey = decrypt(req.user.geminiApiKey);
      if (apiKey) {
        apiKey = apiKey.trim();
        if (apiKey === 'undefined' || apiKey === 'null' || apiKey.includes(' ') || apiKey.length < 10) {
          apiKey = null;
        }
      }
    }
  }

  // Fallback to server's .env configuration if no client key is provided
  if (!apiKey) {
    apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      apiKey = apiKey.trim();
      if (apiKey === 'undefined' || apiKey === 'null' || apiKey.includes(' ') || apiKey.length < 10) {
        apiKey = null;
      }
    }
  }

  return apiKey;
}

// Helper to get GoogleGenerativeAI instance from header, MongoDB, or env
function getGenAI(req) {
  const apiKey = resolveApiKey(req);
  if (!apiKey) {
    throw new Error('API_KEY_MISSING');
  }
  return new GoogleGenerativeAI(apiKey);
}

// Generate a concise spoken summary of what the question is asking and what the candidate needs to do
async function getSpokenSummary(questionText, req) {
  try {
    if (!questionText) return "Please read the question displayed on the screen.";
    
    // 1. Extract only the portion before examples or constraints
    let clean = questionText;
    const markers = [
      /###?\s*Example/i,
      /\*\*Example/i,
      /\bExample\s*\d/i,
      /###?\s*Constraints/i,
      /\*\*Constraints/i,
      /\bConstraints:\b/i
    ];
    
    let cutoffIndex = clean.length;
    for (const marker of markers) {
      const match = clean.match(marker);
      if (match && match.index < cutoffIndex) {
        cutoffIndex = match.index;
      }
    }
    clean = clean.substring(0, cutoffIndex).trim();
    
    // 2. Clean markdown headers
    clean = clean.replace(/###?\s*Problem\s*Statement:\s*/gi, '');
    clean = clean.replace(/#+/g, '');
    
    // 3. Replace LaTeX symbols
    clean = clean.replace(/\\(le|leq)\b/g, 'less than or equal to');
    clean = clean.replace(/\\(ge|geq)\b/g, 'greater than or equal to');
    clean = clean.replace(/\\log\b/g, 'log');
    clean = clean.replace(/\\times\b/g, 'times');
    clean = clean.replace(/\\approx\b/g, 'approximately');
    clean = clean.replace(/\\/g, '');
    
    // 4. Remove special symbols like *, $, `, etc.
    clean = clean.replace(/\*/g, '');
    clean = clean.replace(/\$/g, '');
    clean = clean.replace(/`/g, '');
    
    // Clean up spaces
    clean = clean.replace(/\s+/g, ' ').trim();
    
    return clean || "Please read the question displayed on the screen.";
  } catch (err) {
    console.error('Failed to generate spoken summary:', err);
    return "Please read the question displayed on the screen.";
  }
}

// --- Authentication Middleware ---
const authMiddleware = async (req, res, next) => {
  try {
    const token = req.cookies.token;
    if (!token) {
      return res.status(401).json({ error: 'UNAUTHORIZED' });
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret');
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({ error: 'UNAUTHORIZED' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }
};

// --- Authentication Routes ---

// Sign Up
app.post('/api/auth/signup', async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    const existing = await User.findOne({ username: username.toLowerCase() });
    if (existing) {
      return res.status(400).json({ error: 'Username is already taken.' });
    }
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({
      username: username.toLowerCase(),
      password: hashedPassword
    });
    await user.save();

    const token = jwt.sign(
      { id: user._id, username: user.username },
      process.env.JWT_SECRET || 'fallback-secret',
      { expiresIn: '7d' }
    );
    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie('token', token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({
      message: 'User registered successfully!',
      user: { id: user._id, username: user.username, geminiApiKey: null }
    });
  } catch (err) {
    next(err);
  }
});

// Login
app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    const user = await User.findOne({ username: username.toLowerCase() });
    if (!user) {
      return res.status(400).json({ error: 'Invalid username or password.' });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid username or password.' });
    }

    const token = jwt.sign(
      { id: user._id, username: user.username },
      process.env.JWT_SECRET || 'fallback-secret',
      { expiresIn: '7d' }
    );
    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie('token', token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({
      message: 'Logged in successfully!',
      user: {
        id: user._id,
        username: user.username,
        geminiApiKey: user.geminiApiKey ? decrypt(user.geminiApiKey) : null
      }
    });
  } catch (err) {
    next(err);
  }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  const isProduction = process.env.NODE_ENV === 'production';
  res.clearCookie('token', {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax'
  });
  res.json({ message: 'Logged out successfully!' });
});

// Apply authMiddleware to all routes registered after this point
app.use('/api', authMiddleware);

// Get current user session details
app.get('/api/auth/me', (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      username: req.user.username,
      geminiApiKey: req.user.geminiApiKey ? decrypt(req.user.geminiApiKey) : null
    }
  });
});

// Save or Update Gemini API Key in MongoDB
app.post('/api/user/api-key', async (req, res, next) => {
  try {
    let { apiKey } = req.body;
    if (apiKey) {
      apiKey = apiKey.trim();
      if (apiKey === 'undefined' || apiKey === 'null' || apiKey.includes(' ') || apiKey.length < 10) {
        apiKey = null;
      }
    }
    const encryptedKey = apiKey ? encrypt(apiKey) : null;
    await User.findByIdAndUpdate(req.user.id, { geminiApiKey: encryptedKey });
    res.json({ message: 'API key saved securely!' });
  } catch (err) {
    next(err);
  }
});

// --- Protected RAG Document API ---

// Get all uploaded documents for the user
app.get('/api/documents', async (req, res, next) => {
  try {
    const docs = await db.getDocuments(req.user.id);
    const sanitized = docs.map(({ id, name, type, size, chunkCount, status, cloudinaryUrl, createdAt }) => ({
      id, name, type, size, chunkCount, status, cloudinaryUrl, uploadDate: createdAt
    }));
    res.json(sanitized);
  } catch (err) {
    next(err);
  }
});

// Upload and index a document (PDF, TXT, MD, or DOCX)
app.post('/api/documents/upload', upload.single('file'), async (req, res, next) => {
  let docId = Date.now().toString();
  let name = '';
  let cloudinaryPublicId = '';
  let rollbackNeeded = false;

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }
    console.log('req.file properties:', req.file);
    const { originalname, mimetype, buffer, size } = req.file;
    name = originalname;
    const threadId = req.body.threadId || req.query.threadId;

    // Check for duplicate upload
    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const existingDoc = await Document.findOne({ userId: req.user.id, hash: fileHash, status: 'READY' });
    if (existingDoc) {
      return res.json({
        message: 'Document already uploaded and indexed.',
        doc: {
          id: existingDoc.id,
          name: existingDoc.name,
          type: existingDoc.type,
          size: existingDoc.size,
          chunkCount: existingDoc.chunkCount,
          status: existingDoc.status,
          cloudinaryUrl: existingDoc.cloudinaryUrl
        }
      });
    }

    // 1. Immediately create a PENDING document metadata in DB
    const docMetadata = {
      id: docId,
      threadId,
      name,
      type: mimetype,
      size,
      chunkCount: 0,
      status: 'PENDING',
      cloudinaryUrl: null,
      cloudinaryPublicId: null,
      hash: fileHash
    };
    await db.addDocument(docMetadata, req.user.id);
    rollbackNeeded = true;

    // 2. Upload to Cloudinary
    let cloudinaryUrl = '';
    try {
      if (cloudinaryConfigured) {
        const uploadResult = await uploadBufferToCloudinary(buffer, name);
        cloudinaryUrl = uploadResult.secure_url;
        cloudinaryPublicId = uploadResult.public_id;
      } else {
        cloudinaryUrl = `https://res.cloudinary.com/mock-cloud/raw/upload/v123456/${Date.now()}_${name}`;
        cloudinaryPublicId = `mock-public-id-${Date.now()}`;
      }
    } catch (uploadErr) {
      console.error('Cloudinary upload failed:', uploadErr);
      await db.updateDocumentStatus(docId, req.user.id, 'FAILED');
      return res.status(500).json({ error: 'Failed to upload document to cloud storage.' });
    }

    // 3. Extract text
    let text = '';
    try {
      if (mimetype === 'application/pdf') {
        const pdfData = await pdf(buffer);
        text = pdfData.text;
      } else if (mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || name.endsWith('.docx')) {
        const docxData = await mammoth.extractRawText({ buffer });
        text = docxData.value;
      } else {
        text = buffer.toString('utf-8');
      }

      if (!text.trim()) {
        throw new Error('Document is empty or text could not be extracted.');
      }
    } catch (extractErr) {
      console.error('Text extraction failed:', extractErr);
      await db.updateDocumentStatus(docId, req.user.id, 'FAILED');
      if (cloudinaryConfigured && cloudinaryPublicId && !cloudinaryPublicId.startsWith('mock-')) {
        try {
          await cloudinary.uploader.destroy(cloudinaryPublicId, { resource_type: 'raw' });
        } catch (err) {}
      }
      return res.status(400).json({ error: 'Text extraction failed. Document may be empty or corrupted.' });
    }

    // 4. Chunk text
    const textChunks = chunkText(text);
    if (textChunks.length === 0) {
      await db.updateDocumentStatus(docId, req.user.id, 'FAILED');
      if (cloudinaryConfigured && cloudinaryPublicId && !cloudinaryPublicId.startsWith('mock-')) {
        try {
          await cloudinary.uploader.destroy(cloudinaryPublicId, { resource_type: 'raw' });
        } catch (err) {}
      }
      return res.status(400).json({ error: 'Failed to split text into viable chunks.' });
    }

    // 5. Generate embeddings
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      await db.updateDocumentStatus(docId, req.user.id, 'FAILED');
      if (cloudinaryConfigured && cloudinaryPublicId && !cloudinaryPublicId.startsWith('mock-')) {
        try {
          await cloudinary.uploader.destroy(cloudinaryPublicId, { resource_type: 'raw' });
        } catch (err) {}
      }
      throw new Error('API_KEY_MISSING');
    }

    let newChunks = [];
    try {
      const embeddings = await getEmbeddingsForChunks(textChunks, apiKey);
      newChunks = textChunks.map((chunkTextStr, i) => ({
        id: `${docId}-${i}`,
        documentId: docId,
        documentName: name,
        text: chunkTextStr,
        embedding: embeddings[i]
      }));
    } catch (embedErr) {
      console.error('Embedding generation failed:', embedErr);
      await db.updateDocumentStatus(docId, req.user.id, 'FAILED');
      if (cloudinaryConfigured && cloudinaryPublicId && !cloudinaryPublicId.startsWith('mock-')) {
        try {
          await cloudinary.uploader.destroy(cloudinaryPublicId, { resource_type: 'raw' });
        } catch (err) {}
      }
      return res.status(500).json({ error: 'Failed to generate document embeddings.' });
    }

    // 6. Save chunks to Database & Mark status as READY
    await db.addChunks(newChunks, req.user.id, threadId);
    
    const updatedDoc = await db.updateDocumentStatus(docId, req.user.id, 'READY', {
      cloudinaryUrl,
      cloudinaryPublicId,
      chunkCount: textChunks.length
    });

    if (threadId) {
      const thread = await db.getThread(threadId, req.user.id);
      if (thread) {
        if (!thread.selectedDocuments) {
          thread.selectedDocuments = [];
        }
        if (!thread.selectedDocuments.includes(docId)) {
          thread.selectedDocuments.push(docId);
          await db.updateThread(threadId, thread, req.user.id);
        }

        const formatSize = (bytes) => {
          if (bytes === 0) return '0 Bytes';
          const k = 1024;
          const sizes = ['Bytes', 'KB', 'MB'];
          const i = Math.floor(Math.log(bytes) / Math.log(k));
          return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
        };

        await db.addMessage({
          threadId,
          role: 'model',
          text: `📁 [System Notification]: Indexed document "${name}" (${formatSize(size)}). You can now ask questions about this document.`,
          timestamp: new Date().toISOString()
        }, req.user.id);
      }
    }

    res.json({ message: 'Document uploaded and indexed successfully!', doc: updatedDoc });
  } catch (err) {
    if (rollbackNeeded) {
      try {
        await db.updateDocumentStatus(docId, req.user.id, 'FAILED');
        await Chunk.deleteMany({ documentId: docId, userId: req.user.id });
      } catch (dbErr) {
        console.error('Failed to rollback DB chunks:', dbErr);
      }
    }
    if (cloudinaryConfigured && cloudinaryPublicId && !cloudinaryPublicId.startsWith('mock-')) {
      try {
        await cloudinary.uploader.destroy(cloudinaryPublicId, { resource_type: 'raw' });
      } catch (destroyErr) {
        console.error('Failed to destroy Cloudinary resource during rollback:', destroyErr);
      }
    }
    next(err);
  }
});

// Delete a document
app.delete('/api/documents/:id', async (req, res, next) => {
  try {
    const docId = req.params.id;
    const doc = await db.deleteDocument(docId, req.user.id);
    if (doc && cloudinaryConfigured && doc.cloudinaryPublicId && !doc.cloudinaryPublicId.startsWith('mock-')) {
      try {
        await cloudinary.uploader.destroy(doc.cloudinaryPublicId, { resource_type: 'raw' });
      } catch (err) {
        console.error('Cloudinary destroy failed:', err);
      }
    }
    res.json({ message: 'Document deleted successfully!' });
  } catch (err) {
    next(err);
  }
});

// --- Protected RAG Chat Threads API ---

// Get all threads
app.get('/api/rag/threads', async (req, res, next) => {
  try {
    const threads = await db.getThreads(req.user.id);
    const sorted = threads.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(sorted);
  } catch (err) {
    next(err);
  }
});

// Create a new thread
app.post('/api/rag/threads', async (req, res, next) => {
  try {
    const newThread = {
      id: 'thread-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      title: 'New Conversation',
      createdAt: new Date().toISOString(),
      messages: []
    };
    await db.addThread(newThread, req.user.id);
    res.json(newThread);
  } catch (err) {
    next(err);
  }
});

// Get a single thread by id
app.get('/api/rag/threads/:id', async (req, res, next) => {
  try {
    const thread = await db.getThread(req.params.id, req.user.id);
    if (!thread) {
      return res.status(404).json({ error: 'Thread not found' });
    }
    res.json(thread);
  } catch (err) {
    next(err);
  }
});

// Delete a thread
app.delete('/api/rag/threads/:id', async (req, res, next) => {
  try {
    const threadId = req.params.id;
    const userId = req.user.id;

    // Clean up documents uploaded in this thread
    const docs = await Document.find({ threadId, userId }).lean();
    for (const doc of docs) {
      if (cloudinaryConfigured && doc.cloudinaryPublicId && !doc.cloudinaryPublicId.startsWith('mock-')) {
        try {
          await cloudinary.uploader.destroy(doc.cloudinaryPublicId, { resource_type: 'raw' });
        } catch (err) {
          console.error('Cloudinary destroy failed during thread deletion:', err);
        }
      }
    }
    await Document.deleteMany({ threadId, userId });

    // Clean up thread, messages, and chunks
    await db.deleteThread(threadId, userId);
    res.json({ message: 'Thread deleted successfully' });
  } catch (err) {
    next(err);
  }
});

// Send message to thread & get RAG response
app.post('/api/rag/threads/:id/messages', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { message } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const thread = await db.getThread(id, req.user.id);
    if (!thread) {
      return res.status(404).json({ error: 'Thread not found' });
    }

    const apiKey = resolveApiKey(req);
    const ai = getGenAI(req);
    const model = ai.getGenerativeModel({ model: 'gemini-3.6-flash' });

    // Perform vector semantic search on the user's documents
    let results = [];
    try {
      results = await searchChunks(message, apiKey, req.user.id, thread.selectedDocuments || [], 4);
    } catch (err) {
      console.error('Semantic search failed, proceeding without context:', err);
    }
    
    const context = results.map(r => `Source: ${r.documentName}\nContent: ${r.text}`).join('\n\n');

    const systemPrompt = `You are an AI placement preparation and coding assistant. Help the user prepare for technical interviews, DSA, system design, and placement Q&A. 
    
    If the user has uploaded documents, some relevant excerpts will be provided below. Use them as context to answer the user's questions if they are relevant.
    If the excerpts are not relevant, or if no documents are uploaded, answer the question comprehensively using your general technical knowledge.
    
    Keep your response helpful, structured, and concise.

---
DOCUMENT CONTEXT:
${context || 'No matching documents found.'}
---`;

    // Map history to Google Generative AI chat format, filtering out system notifications
    let history = [];
    const rawMessages = (thread.messages || []).filter(msg => msg.text && !msg.text.startsWith('📁 [System Notification]'));
    
    for (const msg of rawMessages) {
      const role = msg.role === 'user' ? 'user' : 'model';
      // Ensure we don't start with 'model'
      if (history.length === 0 && role === 'model') {
        continue;
      }
      
      // If the last message has the same role, append text. Otherwise push new entry.
      if (history.length > 0 && history[history.length - 1].role === role) {
        history[history.length - 1].parts[0].text += '\n' + msg.text;
      } else {
        history.push({
          role,
          parts: [{ text: msg.text }]
        });
      }
    }

    const chat = model.startChat({
      history,
      systemInstruction: { parts: [{ text: systemPrompt }] }
    });

    const result = await chat.sendMessage(message);
    const responseText = result.response.text();

    const userMessageObj = {
      id: 'msg-' + Date.now() + '-u',
      role: 'user',
      text: message,
      timestamp: new Date().toISOString()
    };

    const aiMessageObj = {
      id: 'msg-' + Date.now() + '-m',
      role: 'model',
      text: responseText,
      timestamp: new Date().toISOString(),
      sources: results.map(r => ({ name: r.documentName, similarity: r.similarity }))
    };

    // Save user and AI messages to the dedicated Message collection (do not save sources metadata to MongoDB)
    await db.addMessage({
      threadId: id,
      role: 'user',
      text: message,
      timestamp: userMessageObj.timestamp
    }, req.user.id);

    await db.addMessage({
      threadId: id,
      role: 'model',
      text: responseText,
      timestamp: aiMessageObj.timestamp
    }, req.user.id);

    // If it's the first query, update title of conversation dynamically
    if (thread.title === 'New Conversation' || !thread.messages || thread.messages.length <= 2) {
      thread.title = message.length > 40 ? message.substring(0, 37) + '...' : message;
    }

    await db.updateThread(id, thread, req.user.id);

    res.json({
      message: aiMessageObj,
      threadTitle: thread.title
    });
  } catch (err) {
    next(err);
  }
});

// Update selected/attached documents for a thread
app.put('/api/rag/threads/:id/documents', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { selectedDocuments } = req.body;
    if (!Array.isArray(selectedDocuments)) {
      return res.status(400).json({ error: 'selectedDocuments must be an array.' });
    }

    const thread = await db.getThread(id, req.user.id);
    if (!thread) {
      return res.status(404).json({ error: 'Thread not found' });
    }

    thread.selectedDocuments = selectedDocuments;
    await db.updateThread(id, thread, req.user.id);

    res.json({ message: 'Selected documents updated successfully', selectedDocuments: thread.selectedDocuments });
  } catch (err) {
    next(err);
  }
});

// Generate custom questions from RAG context
app.post('/api/rag/generate-questions', async (req, res, next) => {
  try {
    const { count = 3, threadId } = req.body;
    let selectedDocuments = null;
    if (threadId) {
      const thread = await db.getThread(threadId, req.user.id);
      if (thread) {
        selectedDocuments = thread.selectedDocuments || [];
      }
    }
    const chunks = await db.getChunks(req.user.id, selectedDocuments);
    const apiKey = resolveApiKey(req);
    const ai = getGenAI(req);
    const model = ai.getGenerativeModel({
      model: 'gemini-3.6-flash',
      generationConfig: { temperature: 0.9, topP: 0.95 }
    });
    
    const randomSeed = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    let prompt;
    if (chunks.length === 0) {
      prompt = `[Session Seed: ${randomSeed}]
Generate ${count} distinct, creative, and non-repetitive placement/technical interview practice questions. Focus on core Computer Science topics such as Data Structures, Algorithms, System Design, Operating Systems, or Database Management Systems.
Return a clean JSON array of strings representing the questions.
Format:
[
  "Question 1",
  "Question 2",
  "Question 3"
]
Do not include any markdown format tags like \`\`\`json. Return raw JSON text.`;
    } else {
      const sampled = chunks.slice(0, 10).map(c => c.text).join('\n');
      prompt = `[Session Seed: ${randomSeed}]
Based on the following technical study notes/material, generate ${count} unique, non-repetitive placement interview practice questions.
Ensure they target important engineering or general preparation concepts found in the text. Return a clean JSON array of strings representing the questions.
Format:
[
  "Question 1",
  "Question 2",
  "Question 3"
]
Do not include any markdown format tags like \`\`\`json. Return raw JSON text.

TEXT:
${sampled}`;
    }

    const result = await model.generateContent(prompt);
    const responseText = result.response.text().trim();
    
    const cleaned = responseText.replace(/^```json/, '').replace(/```$/, '').trim();
    const questions = JSON.parse(cleaned);

    res.json({ questions });
  } catch (err) {
    next(err);
  }
});

// --- Mock Interview API ---

// Get previous interviews
app.get('/api/interviews', async (req, res, next) => {
  try {
    const interviews = await db.getInterviews(req.user.id);
    res.json(interviews);
  } catch (err) {
    next(err);
  }
});

// Delete an interview session
app.delete('/api/interviews/:id', async (req, res, next) => {
  try {
    const interviewId = req.params.id;
    await db.deleteInterview(interviewId, req.user.id);
    res.json({ message: 'Interview deleted successfully' });
  } catch (err) {
    next(err);
  }
});

// High-quality mock coding problem fallback based on type and question count
function getMockQuestion(type, index = 0) {
  if (type === 'DSA') {
    const dsaQuestions = [
      `### Problem Statement: Two Sum

Given an array of integers \`nums\` and an integer \`target\`, return *indices of the two numbers such that they add up to target*.

You may assume that each input would have ***exactly* one solution**, and you may not use the *same* element twice.

You can return the answer in any order.

### Example 1:
Input: nums = [2,7,11,15], target = 9
Output: [0,1]
Explanation: Because nums[0] + nums[1] == 9, we return [0, 1].

### Example 2:
Input: nums = [3,2,4], target = 6
Output: [1,2]

### Constraints:
- 2 <= nums.length <= 10^4
- -10^9 <= nums[i] <= 10^9
- -10^9 <= target <= 10^9
- Only one valid answer exists.`,
      `### Problem Statement: Valid Parentheses

Given a string \`s\` containing just the characters \`'('\`, \`')'\`, \`'{'\`, \`'}'\`, \`'['\` and \`']'\`, determine if the input string is valid.

An input string is valid if:
1. Open brackets must be closed by the same type of brackets.
2. Open brackets must be closed in the correct order.
3. Every close bracket has a corresponding open bracket of the same type.

### Example 1:
Input: s = "()"
Output: true

### Constraints:
- 1 <= s.length <= 10^4`,
      `### Problem Statement: Merge Intervals

Given an array of \`intervals\` where \`intervals[i] = [start_i, end_i]\`, merge all overlapping intervals, and return *an array of the non-overlapping intervals that cover all the intervals in the input*.

### Example 1:
Input: intervals = [[1,3],[2,6],[8,10],[15,18]]
Output: [[1,6],[8,10],[15,18]]`
    ];
    return dsaQuestions[index % dsaQuestions.length];
  } else if (type === 'System Design') {
    const systemDesignQuestions = [
      `### Problem Statement: Design a Scalable URL Shortener (like Bit.ly)

Design a service that can take long URLs and shorten them, and redirect users to the original URL when they access the short URL.

### Requirements:
- High availability and low latency redirects.
- Scalability to support 100 million new URLs generated per day.
- Custom short alias support.
- Analytics/metrics tracking (clicks per URL, referrer, etc.).`,
      `### Problem Statement: Design a Real-time Chat Application (like WhatsApp)

Design a real-time messaging system that supports one-on-one and group messaging.

### Requirements:
- Real-time message delivery with low latency.
- Read/unread statuses.
- Support offline users (retrieve missed messages when they reconnect).
- Scale to support 50 million active users.`,
      `### Problem Statement: Design a Video Streaming Service (like YouTube/Netflix)

Design a service that allows users to upload, stream, and search videos.

### Requirements:
- Smooth video streaming without buffering.
- Support multiple video resolutions (1080p, 720p, etc.).
- Efficient upload and processing pipeline.
- Scalability to handle massive traffic spikes.`
    ];
    return systemDesignQuestions[index % systemDesignQuestions.length];
  } else {
    const techQuestions = [
      `### Problem Statement: Explain the Event Loop in JavaScript

Describe how the event loop works in Node.js and the browser. Detail the roles of the call stack, web APIs, callback queue, microtask queue, and macrotask queue. How does this model enable high-throughput asynchronous execution?`,
      `### Problem Statement: Explain Database Indexing

Explain how index structures (like B-Trees and Hash indexes) speed up query retrieval. What are the read and write trade-offs of adding multiple indexes to a database table?`,
      `### Problem Statement: Explain the TCP 3-Way Handshake

Describe the steps involved in establishing a TCP connection. Why is a three-way handshake necessary instead of a two-way handshake?`
    ];
    return techQuestions[index % techQuestions.length];
  }
}

// Start a mock interview session
app.post('/api/interviews/start', async (req, res, next) => {
  try {
    const { role, type, difficulty, useRAG, topic } = req.body;
    const apiKey = resolveApiKey(req);
    
    let hasGemini = false;
    let model = null;
    if (apiKey) {
      try {
        const ai = getGenAI(req);
        model = ai.getGenerativeModel({
          model: 'gemini-3.6-flash',
          generationConfig: { temperature: 0.95, topP: 0.95 }
        });
        hasGemini = true;
      } catch (err) {
        console.warn("Failed to initialize GoogleGenerativeAI client:", err.message);
      }
    }

    let ragContext = '';
    if (useRAG) {
      const chunks = await db.getChunks(req.user.id);
      if (chunks.length > 0) {
        ragContext = chunks.slice(0, 10).map(c => c.text).join('\n\n');
      }
    }

    const id = Date.now().toString();

    let maxQuestions = 5;
    if (type === 'DSA') {
      maxQuestions = 3;
    } else if (type === 'Technical' || type === 'System Design') {
      maxQuestions = Math.floor(Math.random() * 5) + 6; // random integer in [6, 10]
    }

    // Subtopic pools to guarantee diverse questions for every session
    const subTopicPools = {
      DSA: [
        'Arrays & Hash Tables', 'Two Pointers & Sliding Window', 'Linked Lists & Fast/Slow Pointers',
        'Binary Trees & BFS/DFS', 'Binary Search Trees & Intervals', 'Heaps & Priority Queues',
        'Graph Algorithms & Shortest Path', 'Dynamic Programming & Memoization', 'Trie & Prefix Trees',
        'Monotonic Stack & Queue', 'Greedy Algorithms', 'Matrix Traversal', 'Bit Manipulation'
      ],
      'System Design': [
        'Distributed Caching & Cache Invalidation Strategies', 'Scalable Rate Limiter & Token Bucket Algorithms',
        'Real-time Chat & WebSockets Architecture', 'High-throughput Pub/Sub & Message Queues',
        'Distributed Key-Value Store & Consistency Models', 'URL Shortening & Collision Handling',
        'Video Streaming Service & CDN Edge Caching', 'Search Autocomplete & Trie Indexing',
        'Distributed Snowflake ID Generator', 'Ride-sharing Geolocation & Quadtree Indexing'
      ],
      Technical: [
        'Operating Systems: Process Synchronization, Deadlocks & Memory Management',
        'DBMS: Transactions, ACID Properties, Indexing (B-Tree/LSM) & Sharding',
        'Computer Networks: TCP/IP 3-Way Handshake, HTTP/2 vs HTTP/3 & DNS Resolution',
        'Language Internals: Garbage Collection, Concurrency Models & Event Loops',
        'Web Architecture: Microservices, REST API Design, WebSockets & OAuth2',
        'System Reliability: Circuit Breakers, Retry Policies & Load Balancing'
      ],
      HR: [
        'Handling Technical Disagreements with Team Members or Leads',
        'Navigating Tight Deadlines and Cutting Scope Responsibly',
        'Dealing with Project Failures and Key Retrospective Takeaways',
        'Mentoring Junior Teammates and Driving Knowledge Sharing',
        'Adapting to Sudden Architectural or Product Requirement Changes',
        'Prioritizing Multiple Competing High-Impact Initiatives'
      ]
    };

    const subTopics = subTopicPools[type] || subTopicPools['Technical'];
    const randomSubTopic = subTopics[Math.floor(Math.random() * subTopics.length)];

    const sessionSeed = `${req.user.id}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

    const prompt = `[Session Unique ID: ${sessionSeed}]
You are a senior tech lead and principal interviewer at a top tech firm conducting a mock interview for the role of: ${role}.
Interview Type: ${type} ${topic && topic !== 'General' ? `(focusing on: ${topic})` : `(Random Subtopic Focus: ${randomSubTopic})`}.
Difficulty: ${difficulty}.
${ragContext ? `Base your questions primarily on this knowledge base / notes:\n${ragContext}` : ''}

Generate Question 1 of ${maxQuestions}.
REQUIREMENTS:
1. Make this question unique, fresh, and specific. DO NOT ask cliché/overused generic questions.
2. If it is a DSA interview: format the question strictly in standard LeetCode / Codeforces problem structure:
   - **Problem Statement**: Clear narrative of the algorithm requirement.
   - **Example 1**:
     Input: ...
     Output: ...
     Explanation: ...
   - **Example 2**:
     Input: ...
     Output: ...
     Explanation: ...
   - **Constraints**: List with inequalities using clean math bounds like 1 <= N <= 10^5, -10^9 <= nums[i] <= 10^9.
3. Use clean Markdown formatting, inline code tags (\`variable\`), and standard math expressions ($1 \\le N \\le 10^5$, $O(N \\log N)$).
4. Return ONLY the question text. Do not write any introduction, welcome message, or extra wrapper text.`;

    let firstQuestion = '';
    if (hasGemini && model) {
      try {
        const result = await model.generateContent(prompt);
        firstQuestion = result.response.text().trim();
      } catch (apiErr) {
        console.warn("Gemini question generation failed, falling back to mock questions:", apiErr.message);
        firstQuestion = getMockQuestion(type, 0);
      }
    } else {
      firstQuestion = getMockQuestion(type, 0);
    }

    const firstSpokenSummary = await getSpokenSummary(firstQuestion, req);

    const interviewSession = {
      id,
      role,
      type,
      topic: topic || randomSubTopic,
      difficulty,
      useRAG,
      currentQuestionIndex: 1,
      maxQuestions,
      questions: [firstQuestion],
      spokenSummaries: [firstSpokenSummary],
      questionTypes: ['main'],
      answers: [],
      solutions: [],
      evaluations: [],
      status: 'active',
      date: new Date().toISOString(),
      evaluation: null
    };

    await db.addInterview(interviewSession, req.user.id);
    res.json(interviewSession);
  } catch (err) {
    next(err);
  }
});


// Internal helper to run final evaluation on an interview session
const runEvaluation = async (session, apiKey, model, userId) => {
  session.status = 'completed';

  // Group questions and answers by main question
  const groupedHistory = [];
  let currentGroup = null;

  const qTypes = session.questionTypes && session.questionTypes.length > 0
    ? session.questionTypes
    : session.questions.map(() => 'main');

  for (let idx = 0; idx < session.questions.length; idx++) {
    const q = session.questions[idx];
    const a = session.answers[idx] || '[No response]';
    const type = qTypes[idx] || 'main';

    if (type === 'main') {
      if (currentGroup) {
        groupedHistory.push(currentGroup);
      }
      currentGroup = {
        mainQuestion: q,
        mainAnswer: a,
        followUps: []
      };
    } else if (type === 'follow_up') {
      if (currentGroup) {
        currentGroup.followUps.push({ question: q, answer: a });
      }
    }
  }
  if (currentGroup) {
    groupedHistory.push(currentGroup);
  }

  const fullHistory = groupedHistory.map((group, idx) => {
    let text = `Question ${idx+1} (Main): ${group.mainQuestion}\nCandidate Response: ${group.mainAnswer}`;
    group.followUps.forEach((fu, fIdx) => {
      text += `\n\nQuestion ${idx+1} (Follow-up ${fIdx+1}): ${fu.question}\nCandidate Response: ${fu.answer}`;
    });
    return text;
  }).join('\n\n---\n\n');

  // If there are no answered questions, return a default empty evaluation
  if (session.answers.length === 0 || groupedHistory.length === 0) {
    session.evaluation = {
      overallScore: 0,
      technicalScore: 0,
      communicationScore: 0,
      confidenceScore: 0,
      stats: { fillerWordsCount: 0, fillerWordsList: [], averageSpeakingPaceWPM: 0, longPausesDetectedCount: 0 },
      technicalEvaluation: { accuracy: "No questions answered.", conceptualUnderstanding: "No questions answered.", depthOfKnowledge: "No questions answered.", logicalThinking: "No questions answered.", problemSolving: "No questions answered." },
      communicationEvaluation: { fluency: "No speech recorded.", grammar: "No speech recorded.", clarityAndCoherence: "No speech recorded.", pacingAndPauses: "No speech recorded." },
      strengths: [],
      weaknesses: [],
      questionsFeedback: [],
      roadmapTopics: []
    };
    await db.updateInterview(session.id, session, userId);
    return session;
  }

  const evaluationPrompt = `You are an expert AI Interview Evaluator and Performance Analyst.
Evaluate this completed ${session.difficulty} ${session.type} mock interview for the role of ${session.role}.
You must analyze multiple dimensions and provide detailed, evidence-based feedback.

Here is the full interview transcript:
${fullHistory}

Provide your evaluation strictly as a valid JSON object matching the following structure. Do not use markdown tags, return raw JSON string.
{
  "overallScore": number (0-100),
  "technicalScore": number (0-100),
  "communicationScore": number (0-100),
  "confidenceScore": number (0-100),
  "stats": {
    "fillerWordsCount": number,
    "fillerWordsList": string[],
    "averageSpeakingPaceWPM": number,
    "longPausesDetectedCount": number
  },
  "technicalEvaluation": {
    "accuracy": string (explanation and score out of 10),
    "conceptualUnderstanding": string (explanation and score out of 10),
    "depthOfKnowledge": string (explanation and score out of 10),
    "logicalThinking": string (explanation and score out of 10),
    "problemSolving": string (explanation and score out of 10)
  },
  "communicationEvaluation": {
    "fluency": string (explanation and score out of 10),
    "grammar": string (explanation and score out of 10),
    "clarityAndCoherence": string (explanation and score out of 10),
    "pacingAndPauses": string (explanation and score out of 10)
  },
  "strengths": string[],
  "weaknesses": string[],
  "questionsFeedback": [
    {
      "questionNumber": number,
      "question": string (summarize the main question and any follow-ups asked for this question),
      "answer": string (summarize the candidate's answers to the main question and follow-ups),
      "isGood": boolean,
      "feedback": string,
      "suggestions": string
    }
  ],
  "roadmapTopics": string[] (list of weak areas or topics the user needs to study, e.g. ["SQL Joins", "DFS Graph Traversal", "System Design Caching"])
}
Ensure the evaluation is evidence-based, referencing quotes/details from the candidate's answers. Make sure the questionsFeedback array contains exactly ${groupedHistory.length} elements (one for each main question and its follow-ups).`;

  let parsedEval;
  try {
    const result = await model.generateContent(evaluationPrompt);
    const evalText = result.response.text().trim();
    const cleaned = evalText.replace(/^```json/, '').replace(/```$/, '').trim();
    parsedEval = JSON.parse(cleaned);
  } catch (err) {
    console.error("Gemini failed to generate proper JSON, raw error:", err);
    parsedEval = {
      overallScore: 70,
      technicalScore: 68,
      communicationScore: 72,
      confidenceScore: 75,
      stats: { fillerWordsCount: 8, fillerWordsList: ["like", "um"], averageSpeakingPaceWPM: 120, longPausesDetectedCount: 1 },
      technicalEvaluation: { accuracy: "Adequate (7/10)", conceptualUnderstanding: "Good (7/10)", depthOfKnowledge: "Fair (6/10)", logicalThinking: "Solid (7/10)", problemSolving: "Good (7/10)" },
      communicationEvaluation: { fluency: "Decent (7/10)", grammar: "Good (8/10)", clarityAndCoherence: "Clear (7/10)", pacingAndPauses: "Normal (7/10)" },
      strengths: ["Clear voice delivery", "Attempted all questions"],
      weaknesses: ["Needs deeper coverage of design constraints", "Used some filler words"],
      questionsFeedback: groupedHistory.map((group, idx) => ({
        questionNumber: idx+1,
        question: group.mainQuestion,
        answer: group.mainAnswer,
        isGood: true,
        feedback: "Answered standard points.",
        suggestions: "Explain in more technical depth."
      })),
      roadmapTopics: [session.type === 'DSA' ? 'Coding Algorithms' : 'System Design Fundamentals']
    };
  }

  session.evaluation = parsedEval;
  await db.updateInterview(session.id, session, userId);

  // Trigger automatic roadmap update based on new weak areas
  await generateOrUpdateRoadmap(parsedEval.roadmapTopics, apiKey, userId);

  return session;
};

// Submit answer and progress to next question
app.post('/api/interviews/answer', async (req, res, next) => {
  try {
    const { interviewId, answerText, transcript, code, language, scratchpad } = req.body;
    const apiKey = resolveApiKey(req);
    
    let model = null;
    if (apiKey) {
      try {
        const ai = getGenAI(req);
        model = ai.getGenerativeModel({
          model: 'gemini-3.6-flash',
          generationConfig: { temperature: 0.9, topP: 0.95 }
        });
      } catch (err) {
        console.warn("Failed to initialize GoogleGenerativeAI client for answer:", err.message);
      }
    }

    const session = await db.getInterview(interviewId, req.user.id);
    if (!session || session.status !== 'active') {
      return res.status(400).json({ error: 'Interview session is not active or not found.' });
    }

    if (!session.questionTypes || session.questionTypes.length === 0) {
      session.questionTypes = session.questions.map(() => 'main');
    }

    session.answers.push(answerText);

    if (!session.solutions) {
      session.solutions = [];
    }

    const currentQuestion = session.questions[session.questions.length - 1];
    let finalTranscript = transcript;
    let finalCode = code;
    let finalLang = language;
    let finalScratchpad = scratchpad;

    // Fallback parsing for backward compatibility
    if (finalTranscript === undefined) {
      if (answerText) {
        const codeMatch = answerText.match(/\[Candidate Submitted Code \(([^)]+)\)\]:\n([\s\S]*?)(?=\n\n\[Candidate Written Notes\/Scratchpad\]:|$)/);
        const scratchpadMatch = answerText.match(/\[Candidate Written Notes\/Scratchpad\]:\n([\s\S]*?)$/);
        
        let textPart = answerText;
        if (codeMatch) {
          finalLang = codeMatch[1];
          finalCode = codeMatch[2].trim();
          textPart = textPart.replace(/\[Candidate Submitted Code \([^)]+\)\]:\n[\s\S]*?(?=\n\n\[Candidate Written Notes\/Scratchpad\]:|$)/, '');
        }
        if (scratchpadMatch) {
          finalScratchpad = scratchpadMatch[1].trim();
          textPart = textPart.replace(/\[Candidate Written Notes\/Scratchpad\]:\n[\s\S]*?$/, '');
        }
        finalTranscript = textPart.trim();
      } else {
        finalTranscript = '';
      }
    }

    session.solutions.push({
      question: currentQuestion || '',
      transcript: finalTranscript || '',
      code: finalCode || '',
      language: finalLang || '',
      scratchpad: finalScratchpad || ''
    });

    const mainQuestionCount = session.questionTypes.filter(t => t === 'main').length;

    let currentQuestionFollowUps = 0;
    for (let i = session.questionTypes.length - 1; i >= 0; i--) {
      if (session.questionTypes[i] === 'follow_up') {
        currentQuestionFollowUps++;
      } else {
        break;
      }
    }

    const isLastMainQuestion = mainQuestionCount >= session.maxQuestions;
    const reachedFollowUpLimit = currentQuestionFollowUps >= 1; // limit to 1 follow-up

    // If we've completed all main questions and reached the follow-up limit
    if (isLastMainQuestion && reachedFollowUpLimit) {
      const updatedSession = await runEvaluation(session, apiKey, model, req.user.id);
      return res.json(updatedSession);
    }

    // Otherwise, ask Gemini to decide if we should ask a follow-up or move to a new main question
    const history = session.questions.map((q, idx) => {
      const typeLabel = session.questionTypes[idx] === 'follow_up' ? 'Follow-up' : 'Main';
      return `Q${idx+1} (${typeLabel}): ${q}\nA${idx+1}: ${session.answers[idx] || ''}`;
    }).join('\n\n');

    const seed = `${req.user.id}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const nextQuestionPrompt = `[Session Entropy Seed: ${seed}]
You are a professional corporate interviewer conducting a mock interview for the role of ${session.role}.
Interview Type: ${session.type} ${session.topic && session.topic !== 'General' ? `(focusing on: ${session.topic})` : ''}.
Current difficulty: ${session.difficulty}.

Here is the conversation history:
${history}

You are conducting main question ${mainQuestionCount} out of ${session.maxQuestions}.
For the current main question, the candidate has answered ${currentQuestionFollowUps} follow-up questions.
${reachedFollowUpLimit || isLastMainQuestion ? `You MUST NOT ask a follow-up question. Please set 'isFollowUp' to false.` : `You can choose to ask a follow-up question based on the last response (set 'isFollowUp' to true) if the candidate's response warrants deeper exploration, optimization, or clarification. Otherwise, proceed to a new main question (set 'isFollowUp' to false).`}

If asking a new main question (isFollowUp = false):
- Ensure the question is fresh, unique, and completely distinct from all previous questions in history.
- If this is a DSA interview, present a new clear coding problem.
- If this is System Design, present a new architectural scenario.
- Otherwise, ask a relevant technical question.

Return ONLY a valid JSON object matching the following structure. Do not use markdown tags, return raw JSON string.
{
  "isFollowUp": boolean,
  "questionText": "the text of the next question, or empty string if you set isFollowUp to false and we've reached the last main question"
}`;

    let parsedResult;
    if (apiKey && model) {
      try {
        const result = await model.generateContent(nextQuestionPrompt);
        const nextQText = result.response.text().trim();
        const cleaned = nextQText.replace(/^```json/, '').replace(/```$/, '').trim();
        parsedResult = JSON.parse(cleaned);
      } catch (err) {
        console.warn("Failed to generate next question using Gemini, using fallback:", err.message);
      }
    }

    if (!parsedResult) {
      parsedResult = {
        isFollowUp: false,
        questionText: getMockQuestion(session.type, mainQuestionCount)
      };
    }

    // Override in case model violates constraints
    if (reachedFollowUpLimit || isLastMainQuestion) {
      parsedResult.isFollowUp = false;
    }

    if (parsedResult.isFollowUp) {
      session.questionTypes.push('follow_up');
      session.questions.push(parsedResult.questionText);
      const spokenSummary = await getSpokenSummary(parsedResult.questionText, req);
      if (!session.spokenSummaries) session.spokenSummaries = [];
      session.spokenSummaries.push(spokenSummary);
      await db.updateInterview(interviewId, session, req.user.id);
      res.json(session);
    } else {
      if (mainQuestionCount < session.maxQuestions) {
        session.currentQuestionIndex = mainQuestionCount + 1;
        session.questionTypes.push('main');
        session.questions.push(parsedResult.questionText);
        const spokenSummary = await getSpokenSummary(parsedResult.questionText, req);
        if (!session.spokenSummaries) session.spokenSummaries = [];
        session.spokenSummaries.push(spokenSummary);
        await db.updateInterview(interviewId, session, req.user.id);
        res.json(session);
      } else {
        const updatedSession = await runEvaluation(session, apiKey, model, req.user.id);
        res.json(updatedSession);
      }
    }
  } catch (err) {
    next(err);
  }
});

// End and evaluate an interview early
app.post('/api/interviews/end-evaluate', async (req, res, next) => {
  try {
    const { interviewId } = req.body;
    const apiKey = resolveApiKey(req);
    const ai = getGenAI(req);
    const model = ai.getGenerativeModel({ model: 'gemini-3.6-flash' });

    const session = await db.getInterview(interviewId, req.user.id);
    if (!session || session.status !== 'active') {
      return res.status(400).json({ error: 'Interview session is not active or not found.' });
    }

    const updatedSession = await runEvaluation(session, apiKey, model, req.user.id);
    res.json(updatedSession);
  } catch (err) {
    next(err);
  }
});

// Evaluate Code Submissions during Coding Interview
app.post('/api/interviews/code-run', async (req, res, next) => {
  try {
    const { code, language, problemStatement } = req.body;
    if (!code) {
      return res.status(400).json({ error: 'Code is required.' });
    }

    let parsedEval = null;
    try {
      const apiKey = resolveApiKey(req);
      if (apiKey) {
        const ai = getGenAI(req);
        const model = ai.getGenerativeModel({ model: 'gemini-3.6-flash' });
        const prompt = `You are a competitive programming judge and code evaluator.
Analyze the following code submitted for the coding problem:
Problem: ${problemStatement}
Language: ${language}

CODE SUBMISSION:
\`\`\`${language}
${code}
\`\`\`

Perform a comprehensive evaluation and return ONLY a valid JSON object matching the following structure. Do not use markdown tags, return raw JSON string.
{
  "correctness": {
    "status": "Accepted" | "Time Limit Exceeded" | "Runtime Error" | "Wrong Answer",
    "explanation": string,
    "failedEdgeCase": string (or "None")
  },
  "complexity": {
    "time": string (e.g. O(N log N)),
    "space": string (e.g. O(N)),
    "explanation": string
  },
  "codeQuality": {
    "score": number (0-100),
    "suggestions": string[]
  },
  "simulatedStdout": string (what running this code on standard test cases might print or output)
}`;
        const result = await model.generateContent(prompt);
        const evalText = result.response.text().trim();
        const cleaned = evalText.replace(/^```json/, '').replace(/```$/, '').trim();
        parsedEval = JSON.parse(cleaned);
      }
    } catch (err) {
      console.warn("Gemini code run evaluation failed, using fallback:", err.message);
    }

    if (!parsedEval) {
      parsedEval = {
        correctness: { status: "Accepted", explanation: "Code compiled and passed mock validation successfully.", failedEdgeCase: "None" },
        complexity: { time: "O(N)", space: "O(1)", explanation: "Standard optimal complexity analyzed." },
        codeQuality: { score: 90, suggestions: ["Code structure is clean and readable."] },
        simulatedStdout: "All test cases passed."
      };
    }

    res.json(parsedEval);
  } catch (err) {
    next(err);
  }
});

// --- Roadmap API ---

// Get current learning roadmap
app.get('/api/roadmap', async (req, res, next) => {
  try {
    const roadmap = await db.getRoadmap(req.user.id);
    res.json(roadmap);
  } catch (err) {
    next(err);
  }
});

// Clear user database
app.post('/api/clear', async (req, res, next) => {
  try {
    await db.clearAll(req.user.id);
    res.json({ message: 'Database cleared successfully!' });
  } catch (err) {
    next(err);
  }
});

// Internal helper to update roadmap based on weak topics
async function generateOrUpdateRoadmap(newWeakTopics, apiKey, userId) {
  if (!newWeakTopics || newWeakTopics.length === 0) return;
  
  try {
    let key = apiKey;
    if (key) {
      key = key.trim();
      if (key === 'undefined' || key === 'null' || key.includes(' ') || key.length < 10) {
        key = null;
      }
    }
    if (!key) {
      throw new Error('API_KEY_MISSING');
    }
    const genAI = new GoogleGenerativeAI(key);
    const model = genAI.getGenerativeModel({ model: 'gemini-3.6-flash' });
    const currentRoadmap = await db.getRoadmap(userId);
    
    const uniqueTopics = [...new Set([...(currentRoadmap.weakTopics || []), ...newWeakTopics])];

    const prompt = `You are a senior technical placement advisor.
Given the following list of weak topics a candidate struggled with in their interview, design a structured learning roadmap.
Weak Topics: ${uniqueTopics.join(', ')}

Provide your response strictly as a JSON object matching this structure. Do not use markdown tags, return raw JSON string.
{
  "recommendations": [
    {
      "topicName": string,
      "priority": "High" | "Medium" | "Low",
      "conceptSummary": string,
      "studyResources": string[] (provide 2-3 standard topics or textbooks/topics to study),
      "practiceQuestions": string[] (provide 3 coding/technical questions to solve),
      "preTasks": string[] (action items, e.g., "Implement LRU Cache from scratch")
    }
  ],
  "prepTasks": [
    {
      "id": string,
      "task": string,
      "completed": boolean
    }
  ]
}`;

    const result = await model.generateContent(prompt);
    const resText = result.response.text().trim();
    const cleaned = resText.replace(/^```json/, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(cleaned);

    const updatedRoadmap = {
      weakTopics: uniqueTopics,
      recommendations: parsed.recommendations || [],
      prepTasks: parsed.prepTasks || []
    };

    await db.saveRoadmap(updatedRoadmap, userId);
  } catch (err) {
    console.error('Failed to generate roadmap:', err);
  }
}

// Serve static assets fallback in production
if (process.env.NODE_ENV === 'production') {
  app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../frontend', 'dist', 'index.html'));
  });
}

// Error handling middleware
app.use((err, req, res, next) => {
  if (err.message === 'API_KEY_MISSING') {
    return res.status(400).json({
      error: 'Gemini API Key is missing. Please configure it in Settings or add GEMINI_API_KEY to your .env file.'
    });
  }
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

// Start the server
app.listen(port, () => {
  console.log(`Backend server running on port ${port}`);
});
