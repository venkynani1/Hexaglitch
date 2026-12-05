// Personalised LinkedIn post for each participant, built from the organiser's template.
// LinkedIn only turns @names into real tags when they are picked in its editor, so the post
// keeps the names as text and the screen reminds people to re-select them.
import { BADGES, ROLES, ordinal, type State } from './game';

export const LINKEDIN_PEOPLE = ['Vinod Chandran', 'Satyendu Mohanty', 'Krishna Balagurunathan', 'ShyamalaLakshmi I', 'Babu Duraiswamy', 'Chellameena A', 'Sudha G', 'Annsen V', 'Gokulakrishnan K', 'Kirit Balasubramaniam', 'Venkatesan Ramadass', 'Nishanth S', 'Hari Krishnan'];
// the pages, then Venkatesh Ragipati as the very last tag
export const LINKEDIN_PAGES = ['Hexaware Technologies', 'Mavericks 360 from Hexaware', 'Venkatesh Ragipati'];
export const LINKEDIN_TAGS = '#NEXUS2026 #Hexaware #HexawareTechnologies #Mavericks360 #FutureHexawarian #CampusToCorporate #PreOnboardingExperience #FutureOfWork #YoungProfessionals #Creativity #Collaboration #LearningJourney #NewBeginnings';

const OPENERS = [
  '✨ Not onboarded yet, but already experiencing the journey!',
  '✨ My first day at Hexaware is still ahead of me, but the journey has already begun!',
  '✨ Not a Hexawarian on paper yet, but I already feel part of the journey!',
  '✨ Before the offer letter turns into a desk, the experience has already started!',
];
const ROLE_LINE: Record<string, string> = {
  captain: 'As squad captain, I had the final call on every answer, which taught me a lot about listening before deciding.',
  decoder: 'As our squad’s Decoder, I spent the hour hunting for words, codes and hidden meanings.',
  strategist: 'As our squad’s Strategist, my job was knowing when to push on and when to skip and move.',
  analyst: 'As our squad’s Analyst, I was the one looking for patterns and traps everyone else missed.',
};
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

export function linkedinPost(state: State): string {
  const ev = state.ev; const sq = state.squad; const me = state.me; const mine = state.mine; const count = state.final?.count ?? 0;
  const event = ev.name || 'HEXAVERSE';
  const result = !mine || !sq ? ''
    : mine.rank === 1 ? `Our squad, ${sq.name}, finished as CHAMPIONS out of ${count} squads with ${mine.total} points. 🏆`
    : mine.rank <= 3 ? `Our squad, ${sq.name}, made the podium: ${ordinal(mine.rank)} out of ${count} squads with ${mine.total} points. 🥇`
    : mine.rank <= Math.max(10, Math.ceil(count / 4)) ? `Our squad, ${sq.name}, finished ${ordinal(mine.rank)} out of ${count} squads with ${mine.total} points.`
    : `Our squad, ${sq.name}, took on five worlds of puzzles together and banked ${mine.total} points.`;
  const badges = (mine?.badges ?? []).filter((b) => BADGES[b]).map((b) => BADGES[b].name);
  const badgeLine = badges.length ? ` We also earned the ${badges.join(' and ')} recognition${badges.length > 1 ? 's' : ''}.` : '';
  const role = ROLE_LINE[me.role || ''] ?? `I played as ${ROLES[me.role || '']?.name ?? 'a squad member'}.`;
  return [
    OPENERS[hash(me.id) % OPENERS.length],
    'They say a great career begins with a great opportunity. Sometimes, it begins with an unforgettable experience.',
    `Participating in ${event} as part of NEXUS 2026 by Hexaware Technologies was one such experience for me.`,
    [result + badgeLine, role].filter(Boolean).join(' '),
    'What started as an exciting event turned into a wonderful opportunity to challenge myself, think differently, collaborate with others, and build connections with people who could be part of my future professional journey.',
    'As an aspiring professional preparing to transition from campus to corporate, initiatives like these remind me that professional growth is not limited to technical knowledge. It is equally about creativity, confidence, adaptability, teamwork, and the willingness to learn.',
    'Experiencing this environment even before my official onboarding makes me all the more excited about the journey ahead with Hexaware.',
    'A huge thank you to everyone who made this experience possible and for investing in the growth and engagement of future talent.',
    LINKEDIN_PEOPLE.map((p) => '@' + p).join('\n'),
    LINKEDIN_PAGES.map((p) => '@' + p).join('\n'),
    'Here’s to new connections, fresh perspectives, exciting challenges, and endless possibilities! 🚀',
    'Before the first day. Beyond the classroom. Towards a brighter future.',
    LINKEDIN_TAGS,
  ].join('\n\n');
}
