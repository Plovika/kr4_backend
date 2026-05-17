const mongoose = require('mongoose');
const config = require('../config');

const crmUserSchema = new mongoose.Schema(
  {
    _id: { type: Number, required: true },
    first_name: { type: String, required: true, maxlength: 100 },
    last_name: { type: String, required: true, maxlength: 100 },
    age: { type: Number, required: true },
    created_at: { type: Number, required: true },
    updated_at: { type: Number, required: true },
  },
  { _id: false, versionKey: false }
);

crmUserSchema.index({ first_name: 1, last_name: 1 });

crmUserSchema.pre('validate', async function assignId() {
  if (this._id) return;
  const last = await CrmUser.findOne().sort({ _id: -1 }).select('_id').lean();
  this._id = last ? last._id + 1 : 1;
});

const CrmUser = mongoose.models.CrmUser || mongoose.model('CrmUser', crmUserSchema);

function crmUserToJson(doc) {
  if (!doc) return null;
  const o = doc.toObject ? doc.toObject() : doc;
  return {
    id: o._id,
    first_name: o.first_name,
    last_name: o.last_name,
    age: o.age,
    created_at: o.created_at,
    updated_at: o.updated_at,
  };
}

async function connectMongo() {
  await mongoose.connect(config.mongoUri);
}

module.exports = {
  connectMongo,
  CrmUser,
  crmUserToJson,
};
