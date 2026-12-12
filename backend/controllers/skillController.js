const mongoose = require('mongoose');
const store = require('../storage/dataStore');
const { getMongoStatus } = require('../config/db');
const Skill = require('../models/Skill');

const getSkills = async (req, res) => {
  try {
    if (getMongoStatus()) {
      const skills = await Skill.find();
      return res.json({ success: true, count: skills.length, skills });
    }
    const skills = store.getSkills();
    res.json({ success: true, count: skills.length, skills });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createSkill = async (req, res) => {
  try {
    const { name, category, proficiency, icon, level, isFeatured } = req.body;
    if (!name || !category) {
      return res.status(400).json({ success: false, message: 'Name and Category are required.' });
    }

    const skillPayload = {
      name,
      category,
      proficiency: Number(proficiency) || 80,
      icon: icon || 'Code',
      level: level || 'Advanced',
      isFeatured: !!isFeatured
    };

    let result;
    if (getMongoStatus()) {
      result = await Skill.create(skillPayload);
    } else {
      result = store.createSkill(skillPayload);
    }

    res.status(201).json({ success: true, message: 'Skill created successfully.', skill: result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateSkill = async (req, res) => {
  try {
    const { id } = req.params;
    let updatedSkill;
    if (getMongoStatus()) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        updatedSkill = await Skill.findByIdAndUpdate(id, req.body, { new: true, runValidators: true });
      }
    } else {
      updatedSkill = store.updateSkill(id, req.body);
    }

    if (!updatedSkill) {
      return res.status(404).json({ success: false, message: 'Skill not found.' });
    }

    res.json({ success: true, message: 'Skill updated successfully.', skill: updatedSkill });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteSkill = async (req, res) => {
  try {
    const { id } = req.params;
    let deleted = false;
    if (getMongoStatus()) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        deleted = Boolean(await Skill.findByIdAndDelete(id));
      }
    } else {
      deleted = store.deleteSkill(id);
    }

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Skill not found.' });
    }

    res.json({ success: true, message: 'Skill deleted successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getSkills, createSkill, updateSkill, deleteSkill };
