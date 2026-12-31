import mongoose from 'mongoose';
import {
  CHECKLIST_INPUT_TYPES,
  EVIDENCE_TYPES,
  TEMPLATE_STATUS_VALUES,
} from '../constants/statuses.js';

const checklistItemSchema = new mongoose.Schema(
  {
    itemId: {
      type: String,
      required: [true, 'Checklist itemId is required'],
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Checklist item title is required'],
      trim: true,
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    inputType: {
      type: String,
      enum: CHECKLIST_INPUT_TYPES,
      required: [true, 'inputType is required'],
    },
    options: {
      type: [String],
      default: [],
    },
    required: {
      type: Boolean,
      default: false,
    },
    evidenceTypes: {
      type: [
        {
          type: String,
          enum: EVIDENCE_TYPES,
        },
      ],
      default: [],
    },
    validationRules: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    displayOrder: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'displayOrder must be >= 0'],
    },
  },
  { _id: false }
);

const serviceTemplateSchema = new mongoose.Schema(
  {
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCategory',
      required: [true, 'categoryId is required'],
    },
    name: {
      type: String,
      required: [true, 'Template name is required'],
      trim: true,
      minlength: [2, 'Template name must be at least 2 characters'],
      maxlength: [150, 'Template name cannot exceed 150 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    version: {
      type: Number,
      required: true,
      default: 1,
      min: [1, 'Version must be >= 1'],
    },
    checklistItems: {
      type: [checklistItemSchema],
      default: [],
      validate: {
        validator(items) {
          const ids = items.map((item) => item.itemId);
          return new Set(ids).size === ids.length;
        },
        message: 'Checklist itemId values must be unique within a template',
      },
    },
    evidenceRules: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: TEMPLATE_STATUS_VALUES,
      default: 'draft',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

serviceTemplateSchema.index({ categoryId: 1, name: 1, version: 1 }, { unique: true });
serviceTemplateSchema.index({ categoryId: 1, status: 1 });
serviceTemplateSchema.index({ name: 'text', description: 'text' });

export const ServiceTemplate =
  mongoose.models.ServiceTemplate || mongoose.model('ServiceTemplate', serviceTemplateSchema);
