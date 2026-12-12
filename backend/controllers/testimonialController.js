const mongoose = require('mongoose');
const store = require('../storage/dataStore');
const { getMongoStatus } = require('../config/db');
const Testimonial = require('../models/Testimonial');

const getTestimonials = async (req, res) => {
  try {
    if (getMongoStatus()) {
      const testimonials = await Testimonial.find().sort({ order: 1 });
      return res.json({ success: true, count: testimonials.length, testimonials });
    }
    const testimonials = store.getTestimonials();
    res.json({ success: true, count: testimonials.length, testimonials });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createTestimonial = async (req, res) => {
  try {
    const name = req.body.name || req.body.clientName;
    const designation = req.body.designation || req.body.role;
    const content = req.body.content || req.body.feedback;

    if (!name || !content) {
      return res.status(400).json({ success: false, message: 'Name and testimonial content are required.' });
    }

    const testData = {
      name,
      designation: designation || 'Client',
      company: req.body.company || '',
      content,
      avatar: req.body.avatar || '',
      rating: Number(req.body.rating) || 5,
      project: req.body.project || ''
    };

    let result;
    if (getMongoStatus()) {
      result = await Testimonial.create(testData);
    } else {
      result = store.createTestimonial(testData);
    }

    res.status(201).json({ success: true, message: 'Testimonial created.', testimonial: result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateTestimonial = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = {
      ...req.body,
      ...(req.body.clientName ? { name: req.body.clientName } : {}),
      ...(req.body.role ? { designation: req.body.role } : {}),
      ...(req.body.feedback ? { content: req.body.feedback } : {})
    };
    delete updates.clientName;
    delete updates.role;
    delete updates.feedback;

    let updatedTest;
    if (getMongoStatus()) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        updatedTest = await Testimonial.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
      }
    } else {
      updatedTest = store.updateTestimonial(id, updates);
    }

    if (!updatedTest) {
      return res.status(404).json({ success: false, message: 'Testimonial not found.' });
    }

    res.json({ success: true, message: 'Testimonial updated.', testimonial: updatedTest });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteTestimonial = async (req, res) => {
  try {
    const { id } = req.params;
    let deleted = false;
    if (getMongoStatus()) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        deleted = Boolean(await Testimonial.findByIdAndDelete(id));
      }
    } else {
      deleted = store.deleteTestimonial(id);
    }

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Testimonial not found.' });
    }

    res.json({ success: true, message: 'Testimonial deleted successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getTestimonials, createTestimonial, updateTestimonial, deleteTestimonial };
