// Shared Google Form questions, choices, and fallback links for all 3 SETU forms.

export const GOOGLE_FORMS = {
  need: 'https://docs.google.com/forms/d/e/1FAIpQLSfpOTtIUbv4g216ME419DG_BqF_PCS1chJ0es47HRbkznNA1g/viewform',
  volunteer: 'https://docs.google.com/forms/d/e/1FAIpQLSclY6jrgE1n3PmEiBQuTwO8o5Ew9QuOrN3_zyTnDLEUbpladw/viewform',
  ngo: 'https://docs.google.com/forms/d/e/1FAIpQLSeGRTbtKLqkpfPfiOwpugNvznyA8wNA6Hpkey8RxSYy9PKclA/viewform',
};

export const REPORT_CATEGORIES = [
  'Emergency Medical / Blood Requirement',
  'Urgent Food Rescue (Banquet/Event Leftovers)',
  'Winter Relief / Blanket Distribution',
  'Animal Rescue / Local Hazard',
  'Disaster / Natural Calamity (like flood, earthquake, collapse)',
  'Other',
];

export const VOLUNTEER_SKILLS = [
  'First Aid / Medical',
  'Transportation / Driving',
  'Food Distribution',
  'IT & Communications',
  'Debris Clearing',
  'Other',
];

export const VOLUNTEER_AVAILABILITY_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
  { label: 'Will be available in a few hours', value: 'few_hours' },
];

export const NGO_LEGAL_STRUCTURES = [
  'Public Charitable Trust',
  'Registered Society',
  'Section 8 Company',
  'Other',
];

export const NGO_FOCUS_AREAS = [
  'Healthcare/Medical',
  'Disaster Relief',
  'Food Security',
  'Animal Welfare',
  'Education',
  'Emergency Relief',
  'Other',
];

export const NGO_OPERATION_LEVELS = [
  'Neighborhood/Grassroots',
  'City-Wide',
  'State-Level',
  'National',
];

// Canonical skill definitions aligned with the Volunteer Google Form choices
// and aliases matching legacy seed/backend skill keys.
export const VOLUNTEER_SKILL_CATALOG = [
  {
    id: 'First Aid / Medical',
    aliases: ['first aid', 'first_aid', 'medical', 'emergency_medicine', 'triage', 'wound_care'],
    description: 'Emergency wound dressing, vital signs check, basic life support, and triage aid.',
  },
  {
    id: 'Transportation / Driving',
    aliases: ['transportation', 'transport', 'driving', 'vehicle', 'logistics'],
    description: 'Evacuation support, patient transport, supply courier, and depot logistics.',
  },
  {
    id: 'Food Distribution',
    aliases: ['food distribution', 'food_distribution', 'food', 'ration', 'meal'],
    description: 'Cooked meals packaging, dry ration deliveries, and distribution point support.',
  },
  {
    id: 'IT & Communications',
    aliases: ['it & communications', 'communications', 'communication', 'comms', 'radio', 'crowd_coordination', 'it'],
    description: 'Dispatch coordination, connectivity support, reporting intake, and field alerts.',
  },
  {
    id: 'Debris Clearing',
    aliases: ['debris clearing', 'debris', 'clearing', 'rescue', 'cleanup'],
    description: 'Road/path clearing, light rescue support, and safe site cleanup after hazards.',
  },
];

export function volunteerHasSkill(volunteerSkills, catalogEntry) {
  const normalized = (volunteerSkills || []).map((s) =>
    String(s).toLowerCase().replace(/_/g, ' ').trim()
  );
  const target = catalogEntry.id.toLowerCase();
  return normalized.some((skill) => {
    if (skill === target) return true;
    return catalogEntry.aliases.some((alias) => skill.includes(alias));
  });
}

export function getCustomVolunteerSkills(volunteerSkills) {
  return (volunteerSkills || []).filter((raw) => {
    const skill = String(raw).toLowerCase().replace(/_/g, ' ').trim();
    if (!skill) return false;
    return !VOLUNTEER_SKILL_CATALOG.some(
      (entry) =>
        skill === entry.id.toLowerCase() ||
        entry.aliases.some((alias) => skill.includes(alias))
    );
  });
}
