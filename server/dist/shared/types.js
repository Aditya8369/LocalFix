export const CATEGORY_META = {
    pothole: {
        label: 'Pothole / Road Damage',
        department: 'Roads & Public Works Department',
        email: 'roads-works@municipality.local',
        slaHours: 72,
        description: 'Road surface craters, sunken manholes, or damaged asphalt',
    },
    garbage: {
        label: 'Garbage / Illegal Dumping',
        department: 'Sanitation & Solid Waste Management',
        email: 'sanitation@municipality.local',
        slaHours: 24,
        description: 'Overflowing bins, uncollected waste, or illegal roadside dumping',
    },
    streetlight: {
        label: 'Broken Streetlight',
        department: 'Electrical & Street Lighting Division',
        email: 'streetlights@municipality.local',
        slaHours: 48,
        description: 'Non-functional, flickering, or damaged public street lamps',
    },
    water_leak: {
        label: 'Water Leak / Burst Pipe',
        department: 'Water Supply & Sewerage Board',
        email: 'water-board@municipality.local',
        slaHours: 12,
        description: 'Leaking mains, burst supply lines, or continuous street flooding',
    },
    other: {
        label: 'Other Civic Issue',
        department: 'General Civic Grievance Cell',
        email: 'civic-cell@municipality.local',
        slaHours: 96,
        description: 'Broken signage, open drains, or other public infrastructure hazards',
    },
};
export const STATUS_META = {
    submitted: {
        label: 'Submitted',
        description: 'Auto-complaint dispatched to municipal department',
    },
    acknowledged: {
        label: 'Acknowledged',
        description: 'Reviewed and accepted by municipal official',
    },
    in_progress: {
        label: 'In Progress',
        description: 'Field crew assigned and repair underway',
    },
    resolved: {
        label: 'Resolved',
        description: 'Issue verified fixed and closed',
    },
    rejected: {
        label: 'Rejected',
        description: 'Closed as duplicate, invalid, or out of jurisdiction',
    },
};
export const PRIORITY_THRESHOLDS = {
    HIGH: 5,
    CRITICAL: 15,
};
export function computePriorityFromUpvotes(upvotes) {
    if (upvotes >= PRIORITY_THRESHOLDS.CRITICAL)
        return 'critical';
    if (upvotes >= PRIORITY_THRESHOLDS.HIGH)
        return 'high';
    return 'normal';
}
