const store = require('../storage/dataStore');
const { getMongoStatus } = require('../config/db');
const Profile = require('../models/Profile');

const metricFields = [
  { field: 'completedProjects', label: /projects?/i, format: (value) => `${value}+` },
  { field: 'yearsOfExperience', label: /years?/i, format: (value) => `${String(value).padStart(2, '0')}+` },
  { field: 'technologiesCount', label: /technolog/i, format: (value) => `${value}+` },
  { field: 'clientSatisfaction', label: /satisfaction/i, format: (value) => `${value}%` }
];

const numericMetric = (value) => {
  const parsed = Number.parseFloat(String(value === null || value === undefined ? '' : value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
};

const getProfile = async (req, res) => {
  try {
    if (getMongoStatus()) {
      const profile = await Profile.findOne();
      if (profile) {
        return res.json({ success: true, profile, about: profile.about || {} });
      }
      return res.status(404).json({ success: false, message: 'Profile record not found.' });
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
    delete updates.about;
    let updated;
    if (getMongoStatus()) {
      const currentProfile = await Profile.findOne();
      const stats = Array.isArray(currentProfile?.about?.stats)
        ? currentProfile.about.stats.map((stat) => ({ ...stat }))
        : [];
      let statsChanged = false;
      for (const metric of metricFields) {
        if (Object.prototype.hasOwnProperty.call(req.body, metric.field)) {
          const value = numericMetric(req.body[metric.field]);
          if (value === null) continue;
          const existingStat = stats.find((stat) => metric.label.test(stat.label || ''));
          if (existingStat) {
            existingStat.value = metric.format(value);
            existingStat.counter = value;
          } else {
            stats.push({ label: metric.field, value: metric.format(value), counter: value });
          }
          statsChanged = true;
        }
      }
      const mongoUpdates = { ...updates };
      if (statsChanged) mongoUpdates['about.stats'] = stats;
      updated = await Profile.findOneAndUpdate({}, mongoUpdates, {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        runValidators: true
      });
    }

    const storedProfile = getMongoStatus() ? null : store.updateProfile(updates);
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
    let updated;
    if (getMongoStatus()) {
      const profileUpdates = { about: req.body, updatedAt: new Date() };
      for (const metric of metricFields) {
        const stat = Array.isArray(req.body.stats)
          ? req.body.stats.find((item) => metric.label.test(item.label || ''))
          : null;
        const value = stat ? numericMetric(stat.value) : null;
        if (value !== null) profileUpdates[metric.field] = value;
      }
      updated = await Profile.findOneAndUpdate(
        {},
        { $set: profileUpdates },
        { new: true, runValidators: true }
      );
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Profile record not found.' });
      }
      updated = updated.about;
    } else {
      updated = store.updateAbout(req.body);
    }
    res.json({ success: true, message: 'About section updated successfully.', about: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getProfile, updateProfile, updateAbout };
