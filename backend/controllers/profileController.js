const store = require('../storage/dataStore');
const { getMongoStatus } = require('../config/db');
const Profile = require('../models/Profile');

const getProfile = async (req, res) => {
  try {
    if (getMongoStatus()) {
      const profile = await Profile.findOne();
      if (profile) {
        return res.json({ success: true, profile, about: store.getAbout() });
      }
    }
    const profile = store.getProfile();
    const about = store.getAbout();
    return res.json({ success: true, profile, about });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateProfile = async (req, res) => {
  try {
    const updates = { ...req.body, updatedAt: new Date() };
    let updated;
    if (getMongoStatus()) {
      updated = await Profile.findOneAndUpdate({}, updates, {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
      });
    }

    const storedProfile = store.updateProfile(updates);
    res.json({
      success: true,
      message: 'Profile updated successfully.',
      profile: updated || storedProfile
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateAbout = async (req, res) => {
  try {
    const updated = store.updateAbout(req.body);
    res.json({ success: true, message: 'About section updated successfully.', about: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getProfile, updateProfile, updateAbout };
