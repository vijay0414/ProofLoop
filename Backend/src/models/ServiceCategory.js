import mongoose from 'mongoose';

export function slugifyCategoryName(name = '') {
  return String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const serviceCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      unique: true,
      trim: true,
      minlength: [2, 'Category name must be at least 2 characters'],
      maxlength: [100, 'Category name cannot exceed 100 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [120, 'Category slug cannot exceed 120 characters'],
      default() {
        return this && this.name ? slugifyCategoryName(this.name) : undefined;
      },
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    icon: {
      type: String,
      trim: true,
      default: 'Wrench',
      maxlength: [60, 'Icon identifier cannot exceed 60 characters'],
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'createdBy is required'],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

serviceCategorySchema.pre('validate', function generateSlug(next) {
  if ((!this.slug || this.isModified('name')) && this.name) {
    this.slug = slugifyCategoryName(this.name);
  }
  next();
});

serviceCategorySchema.index({ status: 1 });
serviceCategorySchema.index({ name: 'text', description: 'text', slug: 'text' });

export const ServiceCategory =
  mongoose.models.ServiceCategory || mongoose.model('ServiceCategory', serviceCategorySchema);
