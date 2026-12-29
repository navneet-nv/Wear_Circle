import type { OccasionType, RecommendRequest } from '@wearcircle/shared';

export type Scenario = {
  name: string;
  input: RecommendRequest;
  /** What it can be understood as. More than one where people would disagree too. */
  types: OccasionType[];
};

const JANUARY = '2027-01-20';
const MAY = '2027-05-20';
const AUGUST = '2027-08-10';
const NOVEMBER = '2027-11-05';

/** What people really ask, from the clear to the vague. The date fixes the season. */
export const SCENARIOS: Scenario[] = [
  {
    name: 'wedding reception',
    input: {
      text: 'Friend’s brother’s wedding reception, evening, banquet hall',
      date: NOVEMBER,
    },
    types: ['reception'],
  },
  {
    name: 'haldi',
    input: { text: 'Cousin’s haldi in the morning', date: NOVEMBER },
    types: ['wedding'],
  },
  {
    name: 'mehndi',
    input: { text: 'mehndi function at my sister’s place', date: NOVEMBER },
    types: ['wedding'],
  },
  {
    name: 'puja at home',
    input: { text: 'ghar pe puja hai', date: AUGUST },
    types: ['religious_ceremony'],
  },
  {
    name: 'family function with elders',
    input: { text: 'Family function at nani’s house after a long time', date: NOVEMBER },
    types: ['family_gathering'],
  },
  {
    name: 'college fest',
    input: { text: 'College fest with friends', date: NOVEMBER },
    types: ['college'],
  },
  {
    name: 'party',
    input: { text: 'Party with friends at night', date: NOVEMBER },
    types: ['party'],
  },
  { name: 'first date', input: { text: 'First date at a cafe', date: NOVEMBER }, types: ['date'] },
  {
    name: 'interview',
    input: { text: 'Job interview at a bank', date: MAY },
    types: ['interview'],
  },
  { name: 'office', input: { text: 'Regular day at the office', date: AUGUST }, types: ['office'] },
  {
    name: 'train home',
    input: { text: 'Going home from hostel by train', date: NOVEMBER },
    types: ['travel'],
  },
  {
    name: 'beach trip',
    input: { text: 'Beach trip to Goa', date: MAY },
    types: ['travel', 'casual_outing'],
  },
  {
    name: 'funeral',
    input: { text: 'Funeral of a neighbour’s father', date: NOVEMBER },
    types: ['funeral'],
  },
  {
    name: 'Diwali',
    input: { text: 'Diwali at home with family', date: NOVEMBER },
    types: ['festival'],
  },
  { name: 'Eid', input: { text: 'Eid lunch with family', date: MAY }, types: ['festival'] },
  { name: 'gym', input: { text: 'Gym in the morning', date: AUGUST }, types: ['sports'] },
  {
    name: 'winter wedding in Delhi',
    input: { text: 'Wedding in Delhi at night, outdoor lawn', date: JANUARY },
    types: ['wedding'],
  },
  {
    name: 'monsoon college day',
    input: { text: 'Normal day at college', date: AUGUST },
    types: ['college'],
  },
  {
    name: 'Hinglish',
    input: { text: 'dost ki shaadi hai, shaam ko', date: MAY },
    types: ['wedding'],
  },
  {
    name: 'vague',
    input: { text: 'bahar ja raha hu', date: NOVEMBER },
    types: ['casual_outing', 'other'],
  },
];
