const mongoose = require('mongoose');
const store = require('../storage/dataStore');
const { getMongoStatus } = require('../config/db');
const Service = require('../models/Service');

const getServices = async (req, res) => {
  try {
    if (getMongoStatus()) {
      const services = await Service.find().sort({ order: 1 });
      return res.json({ success: true, count: services.length, services });
    }
    const services = store.getServices();
    res.json({ success: true, count: services.length, services });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createService = async (req, res) => {
  try {
    const { title, icon, image, shortDescription, description, deliverables } = req.body;
    if (!title || !description) {
      return res.status(400).json({ success: false, message: 'Title and Description are required.' });
    }

    const slug = req.body.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    const servicePayload = {
      title,
      slug,
      icon: icon || 'Monitor',
      image: image || '',
      shortDescription: shortDescription || description.slice(0, 100),
      description,
      deliverables: Array.isArray(deliverables) ? deliverables : []
    };

    let result;
    if (getMongoStatus()) {
      result = await Service.create(servicePayload);
    } else {
      result = store.createService(servicePayload);
    }

    res.status(201).json({ success: true, message: 'Service created successfully.', service: result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateService = async (req, res) => {
  try {
    const { id } = req.params;
    let updatedService;
    if (getMongoStatus()) {
      updatedService = mongoose.Types.ObjectId.isValid(id)
        ? await Service.findByIdAndUpdate(id, req.body, { new: true, runValidators: true })
        : await Service.findOneAndUpdate({ slug: id }, req.body, { new: true, runValidators: true });
    } else {
      updatedService = store.updateService(id, req.body);
    }

    if (!updatedService) {
      return res.status(404).json({ success: false, message: 'Service not found.' });
    }

    res.json({ success: true, message: 'Service updated successfully.', service: updatedService });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteService = async (req, res) => {
  try {
    const { id } = req.params;
    let deleted = false;
    if (getMongoStatus()) {
      const doc = mongoose.Types.ObjectId.isValid(id)
        ? await Service.findByIdAndDelete(id)
        : await Service.findOneAndDelete({ slug: id });
      deleted = Boolean(doc);
    } else {
      deleted = store.deleteService(id);
    }

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Service not found.' });
    }

    res.json({ success: true, message: 'Service deleted successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getServices, createService, updateService, deleteService };
