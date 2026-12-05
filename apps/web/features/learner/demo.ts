export const learner = {
  name: 'Nethmi Perera',
  firstName: 'Nethmi',
  initials: 'NP',
  reference: 'RS-DEMO-024',
  branch: 'Main branch',
  instructor: 'Kasun Silva',
  completedLessons: 4,
  lessonAllowance: 12,
};

export const lessons = [
  { id: 'road-driving', day: '02', month: 'DEC', date: 'Wednesday, 2 December', time: '9:00 AM', title: 'On-road driving', focus: 'Safe lane changes and junctions', status: 'Confirmed', upcoming: true },
  { id: 'parking', day: '05', month: 'DEC', date: 'Saturday, 5 December', time: '10:30 AM', title: 'Reversing & parking', focus: 'Straight-line reversing and bay parking', status: 'Confirmed', upcoming: true },
  { id: 'vehicle-control', day: '25', month: 'NOV', date: 'Wednesday, 25 November', time: '9:00 AM', title: 'Vehicle control', focus: 'Smooth starts, stops and clutch control', status: 'Completed', upcoming: false },
] as const;

export const stages = [
  { title: 'Registration', description: 'Learner profile and training package', status: 'Complete' },
  { title: 'Written exam', description: 'Official theory exam', status: 'Complete' },
  { title: 'Practical training', description: 'Build skills with your instructor', status: 'In progress' },
  { title: 'Practical test', description: 'DMT driving assessment', status: 'Upcoming' },
  { title: 'Driving licence', description: 'Record licence issuance', status: 'Upcoming' },
] as const;

export const skills = [
  { title: 'Vehicle controls', value: 85 },
  { title: 'Starting and stopping', value: 75 },
  { title: 'Road positioning', value: 55 },
  { title: 'Reversing and parking', value: 35 },
];
