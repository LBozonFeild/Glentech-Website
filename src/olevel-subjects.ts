// Official Cambridge O Level subject directory (Cambridge O Level section only;
// IGCSE and AS/A Level entries on the same page are excluded).
// Source: https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-o-level/subjects/
// Checked: 2026-12-16. 35 subjects, official names with syllabus codes.
export interface OLevelSubject {
  name: string;
  code: string;
}

export const oLevelSubjects: OLevelSubject[] = [
  { name: 'Accounting', code: '7707' },
  { name: 'Arabic', code: '3180' },
  { name: 'Art & Design', code: '6090' },
  { name: 'Bangladesh Studies', code: '7094' },
  { name: 'Bengali', code: '3204' },
  { name: 'Biblical Studies', code: '2035' },
  { name: 'Biology', code: '5090' },
  { name: 'Business', code: '7081' },
  { name: 'Business Studies', code: '7115' },
  { name: 'Chemistry', code: '5070' },
  { name: 'Commerce', code: '7100' },
  { name: 'Computer Science', code: '2210' },
  { name: 'Economics', code: '2281' },
  { name: 'English Language', code: '1123' },
  { name: 'Environmental Management', code: '5014' },
  { name: 'Fashion & Textiles', code: '6130' },
  { name: 'Food & Nutrition', code: '6065' },
  { name: 'Geography', code: '2217' },
  { name: 'Global Perspectives', code: '2069' },
  { name: 'History', code: '2147' },
  { name: 'Islamic Studies', code: '2068' },
  { name: 'Islamiyat', code: '2058' },
  { name: 'Literature in English', code: '2010' },
  { name: 'Mathematics - Additional', code: '4037' },
  { name: 'Mathematics (Syllabus D)', code: '4024' },
  { name: 'Pakistan Studies', code: '2059' },
  { name: 'Physics', code: '5054' },
  { name: 'Sanskrit', code: '3216' },
  { name: 'Science - Combined', code: '5129' },
  { name: 'Sinhala', code: '3205' },
  { name: 'Sociology', code: '2251' },
  { name: 'Statistics', code: '4040' },
  { name: 'Tamil', code: '3226' },
  { name: 'Urdu - First Language', code: '3247' },
  { name: 'Urdu - Second Language', code: '3248' },
];
