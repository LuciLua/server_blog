require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');

const Post = require('./models/Post');

const app = express();
const PORT = process.env.PORT;

// var origins = [
//     "https://frontend-blogadmin.vercel.app",
//     "https://blog.lucilua.com.br"
// ]

if (process.env.NODE_ENV != 'production') {
    // origins.push('http://localhost:3000')
    console.log('dev mode')
} else {
    console.log('prod mode')
}

const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

app.use(helmet());

app.use(express.json({ limit: '100kb' }));

app.use('/api/', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: 'draft-7',
    legacyHeaders: false
}));


// Middleware de autenticação

const crypto = require('crypto');

function authenticateToken(req, res, next) {
    const authorization = req.headers.authorization;
    const expectedToken = process.env.API_TOKEN;

    if (!expectedToken) {
        console.error('API_TOKEN não configurado!');
        return res.status(500).json({
            error: 'Erro de configuração do servidor'
        });
    }

    if (!authorization || !authorization.startsWith('Bearer ')) {
        return res.status(401).json({
            error: 'Autenticação necessária'
        });
    }

    const receivedToken = authorization.slice(7);

    const received = Buffer.from(receivedToken);
    const expected = Buffer.from(expectedToken);

    if (
        received.length !== expected.length ||
        !crypto.timingSafeEqual(received, expected)
    ) {
        return res.status(403).json({
            error: 'Acesso não autorizado'
        });
    }

    next();
}


const ALLOWED_FIELDS = [
    'title',
    'slug',
    'excerpt',
    'author',
    'capa',
    'content'
];

function validatePost(req, res, next) {
    const body = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({
            error: 'Dados inválidos'
        });
    }

    const keys = Object.keys(body);

    if (keys.some(key => !ALLOWED_FIELDS.includes(key))) {
        return res.status(400).json({
            error: 'Campo não permitido'
        });
    }

    const requiredFields = [
        'title',
        'slug',
        'excerpt',
        'author',
        'content'
    ];

    for (const field of requiredFields) {
        if (
            typeof body[field] !== 'string' ||
            !body[field].trim()
        ) {
            return res.status(400).json({
                error: `Campo obrigatório inválido: ${field}`
            });
        }
    }

    const limits = {
        title: 200,
        slug: 200,
        excerpt: 1000,
        author: 100,
        capa: 2048,
        content: 100000
    };

    for (const [field, value] of Object.entries(body)) {
        if (
            typeof value !== 'string' ||
            value.length > limits[field]
        ) {
            return res.status(400).json({
                error: `Valor inválido no campo: ${field}`
            });
        }
    }

    next();
}

function validatePostUpdate(req, res, next) {
    const body = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({
            error: 'Dados inválidos'
        });
    }

    const keys = Object.keys(body);

    if (
        keys.length === 0 ||
        keys.some(key => !ALLOWED_FIELDS.includes(key))
    ) {
        return res.status(400).json({
            error: 'Campos de atualização inválidos'
        });
    }

    const limits = {
        title: 200,
        slug: 200,
        excerpt: 1000,
        author: 100,
        capa: 2048,
        content: 100000
    };

    for (const [field, value] of Object.entries(body)) {
        if (
            typeof value !== 'string' ||
            (field !== 'capa' && !value.trim()) ||
            value.length > limits[field]
        ) {
            return res.status(400).json({
                error: `Valor inválido no campo: ${field}`
            });
        }
    }

    next();
}


// Rotas API


// GET /api/posts/ (busca lista de posts)
app.get('/api/posts', async (req, res) => {
    try {
        const posts = await Post.find().sort({ createdAt: -1 });
        res.json(posts);
    } catch (err) {
        console.error('Erro ao consultar post:', err);

        res.status(500).json({
            error: 'Erro interno ao consultar post'
        });
    }
});

// GET /api/posts/:id (buscar por ID)
app.get('/api/posts/id/:id', async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                error: 'ID inválido'
            });
        }

        const post = await Post.findById(id);

        if (!post) {
            return res.status(404).json({
                error: 'Post não encontrado'
            });
        }

        res.json(post);
    } catch (err) {
        console.error('Erro ao consultar post:', err);

        res.status(500).json({
            error: 'Erro interno ao consultar post'
        });
    }
});

// GET /api/posts/:slug
app.get('/api/posts/:slug', async (req, res) => {
    try {
        const post = await Post.findOne({ slug: req.params.slug });
        if (!post) return res.status(404).json({ error: 'Post não encontrado' });
        res.json(post);
    } catch (err) {
        console.error('Erro ao consultar post:', err);

        res.status(500).json({
            error: 'Erro interno ao consultar post'
        });
    }
});

// POST Criar post
app.post(
    '/api/posts',
    authenticateToken,
    validatePost,
    async (req, res) => {
        try {
            const newPost = new Post(req.body);
            await newPost.save();

            return res.status(201).json(newPost);
        } catch (err) {
            if (err.code === 11000) {
                return res.status(409).json({
                    error: 'Já existe um post com esse slug'
                });
            }

            console.error('Erro ao criar post:', err);

            return res.status(400).json({
                error: 'Não foi possível criar o post'
            });
        }
    }
);

// DELETE Excluir post
app.delete(
    '/api/posts/:id',
    authenticateToken,
    async (req, res) => {
        try {
            const { id } = req.params;

            if (!mongoose.isValidObjectId(id)) {
                return res.status(400).json({
                    error: 'ID inválido'
                });
            }

            const deletedPost = await Post.findByIdAndDelete(id);

            if (!deletedPost) {
                return res.status(404).json({
                    error: 'Post não encontrado'
                });
            }

            return res.json({
                message: 'Post deletado com sucesso!'
            });
        } catch (err) {
            console.error('Erro ao excluir post:', err);

            return res.status(500).json({
                error: 'Erro ao excluir post'
            });
        }
    }
);

// PUT Atualizar post
app.put(
    '/api/posts/:id',
    authenticateToken,
    validatePostUpdate,
    async (req, res) => {
        try {
            const { id } = req.params;

            if (!mongoose.isValidObjectId(id)) {
                return res.status(400).json({
                    error: 'ID inválido'
                });
            }

            const updatedPost = await Post.findByIdAndUpdate(
                id,
                {
                    $set: req.body
                },
                {
                    returnDocument: 'after',
                    runValidators: true,
                    strict: 'throw'
                }
            );

            if (!updatedPost) {
                return res.status(404).json({
                    error: 'Post não encontrado'
                });
            }

            return res.json(updatedPost);
        } catch (err) {
            if (err.code === 11000) {
                return res.status(409).json({
                    error: 'Já existe um post com esse slug'
                });
            }

            console.error('Erro ao atualizar post:', err);

            return res.status(400).json({
                error: 'Não foi possível atualizar o post'
            });
        }
    }
);

// Iniciar servidor
async function startServer() {
    try {
        if (!process.env.API_TOKEN) {
            throw new Error('API_TOKEN não configurado');
        }

        if (!process.env.PASSWORD) {
            throw new Error('PASSWORD do MongoDB não configurada');
        }

        if (!PORT) {
            throw new Error('PORT não configurada');
        }

        const MONGO_URI = `mongodb+srv://lucilua81_db_user:${encodeURIComponent(process.env.PASSWORD)}@clusterblog.przjngv.mongodb.net/thelucilens?retryWrites=true&w=majority&appName=clusterblog`;

        await mongoose.connect(MONGO_URI);

        console.log('MongoDB conectado!');

        app.listen(PORT, () => {
            console.log(`Servidor rodando na porta ${PORT}`);
        });

    } catch (err) {
        console.error('Falha ao iniciar servidor:', err);
        process.exit(1);
    }
}

startServer();