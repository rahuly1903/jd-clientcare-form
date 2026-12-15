const mongoose = require("mongoose");

const highJewelryFormSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    phone: {
      type: String,
      default: "",
      trim: true,
    },
    state: {
      type: String,
      required: true,
      trim: true,
    },
    viewingPreference: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    collection: "highJewelryForm",
    timestamps: true,
  }
);

module.exports = mongoose.model("HighJewelryForm", highJewelryFormSchema);
