import mongoose from "mongoose";

const courseCatalogCacheSchema = new mongoose.Schema({
  url: { type: String, required: true, unique: true },
  body: { type: String, required: true },
  contentType: { type: String, required: true },
  fetchedAt: { type: Date, required: true },
}, { collection: "course_catalog_cache", versionKey: false });

export const CourseCatalogCache = mongoose.models.CourseCatalogCache ||
  mongoose.model("CourseCatalogCache", courseCatalogCacheSchema);
