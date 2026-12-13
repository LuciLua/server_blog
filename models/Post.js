
const mongoose = require('mongoose');

const PostSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 200
    },

    slug: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        maxlength: 200
    },

    excerpt: {
        type: String,
        required: true,
        trim: true,
        maxlength: 1000
    },

    author: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },

    capa: {
        type: String,
        trim: true,
        maxlength: 2048,
        default: ''
    },

    content: {
        type: String,
        required: true,
        maxlength: 100000
    }

}, {
    timestamps: true,
    strict: 'throw'
});

module.exports = mongoose.model('Post', PostSchema);
