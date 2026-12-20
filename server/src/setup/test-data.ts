/**
 * Builds a large, realistic set of test records (Settings > Test data).
 *
 * Pure: no database access, so it can be tested on its own. Every link follows the
 * app's rules: a deal's person is at the deal's company, and a contact or task about
 * both a person and a deal is about a person at that deal's company.
 */

export interface TestDataInput {
  /** How many companies, people, deals and contacts to make (each). */
  count: number;
  taskCount: number;
  now: Date;
  /** Returns a number in [0, 1). Pass a seeded one for repeatable results. */
  rand: () => number;
  newId: () => string;
  userIds: string[];
  industryIds: string[];
  stageIds: string[];
  contactTypeIds: string[];
  statusIds: string[];
  priorityIds: string[];
}

export interface TestData {
  companies: { id: string; name: string; website: string; phone: string; email: string; address: string }[];
  companyIndustries: { companyId: string; industryId: string }[];
  people: { id: string; firstName: string; lastName: string; email: string; phone: string; title: string; companyId: string | null; ownerId: string }[];
  deals: { id: string; title: string; amount: number; stageId: string; companyId: string; personId: string | null; ownerId: string; expectedCloseDate: Date }[];
  contacts: { id: string; typeId: string; subject: string; description: string; personId: string | null; dealId: string | null; companyId: string | null; userId: string; createdAt: Date }[];
  tasks: { id: string; title: string; description: string; personId: string | null; dealId: string; assigneeId: string; dueDate: Date; statusId: string; priorityId: string }[];
}

const FIRST = ['Alice', 'Ben', 'Chloe', 'Daniel', 'Ella', 'Finn', 'Grace', 'Harry', 'Isla', 'Jack', 'Kate', 'Liam', 'Mia', 'Noah', 'Olivia', 'Priya', 'Quinn', 'Ruby', 'Sam', 'Tara', 'Umar', 'Vera', 'Will', 'Xena', 'Yusuf', 'Zoe'];
const LAST = ['Adams', 'Brown', 'Chen', 'Davies', 'Evans', 'Fraser', 'Garcia', 'Hughes', 'Ito', 'Jones', 'Khan', 'Lewis', 'Murphy', 'Nguyen', 'Owen', 'Patel', 'Quinn', 'Roberts', 'Singh', 'Taylor', 'Usman', 'Walker', 'Young', 'Zhang'];
const TITLES = ['CEO', 'CFO', 'CTO', 'Head of Operations', 'Procurement Manager', 'IT Director', 'Finance Manager', 'Product Manager', 'Office Manager', 'Sales Director', 'Buyer', 'Engineering Lead'];
const NAME_A = ['Blue', 'North', 'Bright', 'Silver', 'Green', 'Summit', 'Harbour', 'Red', 'Golden', 'Iron', 'Clear', 'Swift', 'Oak', 'River', 'Stone', 'Maple', 'Pioneer', 'Atlas', 'Cedar', 'Coastal'];
const NAME_B = ['Ridge', 'Wave', 'Field', 'Bridge', 'Point', 'Gate', 'Valley', 'Peak', 'Works', 'Line', 'Path', 'Grove', 'Labs', 'Systems', 'Logistics', 'Foods', 'Energy', 'Health', 'Finance', 'Media'];
const SUFFIX = ['Ltd', 'Group', 'Inc', 'Partners', 'Co', 'Holdings'];
const CITIES = ['Springfield', 'Austin', 'Portland', 'Leeds', 'Bristol', 'Denver', 'Manchester', 'Toronto', 'Sydney', 'Dublin'];
const STREETS = ['High St', 'Market Rd', 'Station Ave', 'Park Lane', 'Mill Rd', 'Church St', 'Innovation Dr', 'Harbour Way'];
const DEAL_KINDS = ['Licence', 'Renewal', 'Implementation', 'Support Contract', 'Expansion', 'Pilot', 'Migration', 'Training', 'Consulting', 'Upgrade'];
const SUBJECTS = ['Discovery call', 'Sent proposal', 'Pricing questions', 'Demo follow-up', 'Contract review', 'Quarterly check-in', 'Requirements workshop', 'Budget discussion', 'Intro meeting', 'Renewal reminder'];
const NOTES = [
  'Interested, wants a revised quote by the end of the month.',
  'Asked for references from similar customers.',
  'Decision expected after their board meeting.',
  'Raised concerns about the implementation timeline.',
  'Happy with the demo; looping in their finance team.',
  'Budget approved in principle, waiting on sign-off.',
  'Prefers email; follow up next week.',
  'Comparing us with two other suppliers.',
];
const TASKS = ['Send revised quote', 'Book follow-up meeting', 'Prepare contract', 'Chase signed order', 'Share case study', 'Confirm requirements'];

const DAY = 24 * 60 * 60 * 1000;

export function buildTestData(input: TestDataInput): TestData {
  const { count, rand, newId, now } = input;
  if (input.userIds.length === 0) throw new Error('At least one user is needed to own the test data');

  const pick = <T>(list: T[]): T => list[Math.floor(rand() * list.length)];
  const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const phone = () => `+1-555-01${String(between(0, 99)).padStart(2, '0')}`;
  // A tag shared by everything in this batch, so names and addresses from separate runs don't clash.
  const batch = now.getTime().toString(36).slice(-4);

  const companies: TestData['companies'] = [];
  const companyIndustries: TestData['companyIndustries'] = [];
  for (let i = 0; i < count; i++) {
    const name = `${NAME_A[i % NAME_A.length]} ${NAME_B[Math.floor(i / NAME_A.length) % NAME_B.length]} ${pick(SUFFIX)}`;
    const domain = `${slug(name)}-${batch}${i}.example.com`;
    const id = newId();
    companies.push({
      id,
      name,
      website: `https://${domain}`,
      phone: phone(),
      email: `info@${domain}`,
      address: `${between(1, 999)} ${pick(STREETS)}, ${pick(CITIES)}`,
    });
    if (input.industryIds.length > 0) {
      const first = pick(input.industryIds);
      companyIndustries.push({ companyId: id, industryId: first });
      const second = pick(input.industryIds);
      if (rand() < 0.2 && second !== first) companyIndustries.push({ companyId: id, industryId: second });
    }
  }

  const people: TestData['people'] = [];
  for (let i = 0; i < count; i++) {
    const firstName = pick(FIRST);
    const lastName = pick(LAST);
    // Most people work somewhere; a few have no company yet.
    const company = rand() < 0.95 ? pick(companies) : null;
    const domain = company ? company.email.split('@')[1] : `mail-${batch}.example.com`;
    people.push({
      id: newId(),
      firstName,
      lastName,
      email: `${slug(firstName)}.${slug(lastName)}${i}@${domain}`,
      phone: phone(),
      title: pick(TITLES),
      companyId: company?.id ?? null,
      ownerId: pick(input.userIds),
    });
  }

  const companyById = new Map(companies.map((c) => [c.id, c]));
  const employed = people.filter((p) => p.companyId);
  const peopleAt = new Map<string, typeof people>();
  for (const p of employed) peopleAt.set(p.companyId!, [...(peopleAt.get(p.companyId!) ?? []), p]);

  const deals: TestData['deals'] = [];
  for (let i = 0; i < count; i++) {
    // A deal is at a company; most have a person, always someone at that company.
    const anchor = pick(employed);
    const companyId = anchor.companyId!;
    const person = rand() < 0.85 ? pick(peopleAt.get(companyId)!) : null;
    deals.push({
      id: newId(),
      title: `${companyById.get(companyId)!.name.split(' ').slice(0, 2).join(' ')} ${pick(DEAL_KINDS)}`,
      amount: between(10, 1000) * 500,
      stageId: pick(input.stageIds),
      companyId,
      personId: person?.id ?? null,
      ownerId: pick(input.userIds),
      expectedCloseDate: new Date(now.getTime() + between(-90, 180) * DAY),
    });
  }

  const contacts: TestData['contacts'] = [];
  for (let i = 0; i < count; i++) {
    const createdAt = new Date(now.getTime() - between(0, 365) * DAY - between(0, DAY - 1));
    const base = { id: newId(), typeId: pick(input.contactTypeIds), subject: pick(SUBJECTS), description: pick(NOTES), userId: pick(input.userIds), createdAt };
    if (rand() < 0.7) {
      // About a deal, and someone at the deal's company when there is one to name.
      const deal = pick(deals);
      const candidates = peopleAt.get(deal.companyId) ?? [];
      const personId = deal.personId ?? (candidates.length > 0 ? pick(candidates).id : null);
      contacts.push({ ...base, dealId: deal.id, personId, companyId: deal.companyId });
    } else {
      const person = pick(people);
      contacts.push({ ...base, dealId: null, personId: person.id, companyId: person.companyId });
    }
  }

  const tasks: TestData['tasks'] = [];
  for (let i = 0; i < input.taskCount; i++) {
    const deal = pick(deals);
    tasks.push({
      id: newId(),
      title: pick(TASKS),
      description: pick(NOTES),
      dealId: deal.id,
      personId: deal.personId,
      assigneeId: pick(input.userIds),
      dueDate: new Date(now.getTime() + between(-10, 30) * DAY),
      statusId: pick(input.statusIds),
      priorityId: pick(input.priorityIds),
    });
  }

  return { companies, companyIndustries, people, deals, contacts, tasks };
}

/** A small seeded random number generator (mulberry32), so tests can repeat a run exactly. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
