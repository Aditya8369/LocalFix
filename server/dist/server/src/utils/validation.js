import { z } from 'zod';
export const registerSchema = z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().email('Invalid email address').max(120).toLowerCase(),
    password: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .max(128),
    ward: z.string().trim().max(80).optional().default(''),
});
export const loginSchema = z.object({
    email: z.string().trim().email('Invalid email address').max(120).toLowerCase(),
    password: z.string().min(1, 'Password is required').max(128),
});
export const issueCategorySchema = z.enum([
    'pothole',
    'garbage',
    'streetlight',
    'water_leak',
    'other',
]);
export const issueStatusSchema = z.enum([
    'submitted',
    'acknowledged',
    'in_progress',
    'resolved',
    'rejected',
]);
export const createIssueSchema = z.object({
    title: z
        .string()
        .trim()
        .min(5, 'Title must be at least 5 characters')
        .max(140, 'Title must be at most 140 characters'),
    description: z
        .string()
        .trim()
        .min(10, 'Description must be at least 10 characters')
        .max(2000, 'Description must be at most 2000 characters'),
    category: issueCategorySchema,
    latitude: z.coerce
        .number()
        .min(-90, 'Latitude must be between -90 and 90')
        .max(90, 'Latitude must be between -90 and 90'),
    longitude: z.coerce
        .number()
        .min(-180, 'Longitude must be between -180 and 180')
        .max(180, 'Longitude must be between -180 and 180'),
    address: z
        .string()
        .trim()
        .min(3, 'Address or landmark is required')
        .max(240),
    ward: z
        .string()
        .trim()
        .min(1, 'Ward or neighborhood name is required')
        .max(80),
    photoAlt: z.string().trim().max(200).optional().default(''),
});
export const updateStatusSchema = z.object({
    status: issueStatusSchema,
    note: z
        .string()
        .trim()
        .min(3, 'Please provide a brief status update note for residents')
        .max(1000),
});
export const listIssuesQuerySchema = z.object({
    category: issueCategorySchema.optional(),
    status: issueStatusSchema.optional(),
    priority: z.enum(['normal', 'high', 'critical']).optional(),
    ward: z.string().trim().max(80).optional(),
    search: z.string().trim().max(120).optional(),
    sort: z
        .enum(['upvotes', 'newest', 'priority', 'nearest'])
        .optional()
        .default('upvotes'),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
export const nearbyQuerySchema = z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    radius: z.coerce.number().min(10).max(5000).optional().default(120),
    category: issueCategorySchema.optional(),
});
