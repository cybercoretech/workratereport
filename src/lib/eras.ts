// The eras the owner lived through: the cards on the About page and the page behind each one.
// The memories are theirs (quotes are their words, never invented); dates and results are checked.
import { getCollection } from 'astro:content';
import HISTORY from '../data/title-history.json';

const names = new Map((await getCollection('wrestlers')).map((w) => [w.id, w.data.name]));
export const nameOf = (id: string) => { const n = names.get(id); if (!n) throw new Error(`Eras: no wrestler page for "${id}"`); return n; };
/** [[ric-flair]] or [[ric-flair|Flair]] = a wrestler's page; {{awa|the AWA}} = a promotion's page. */
export const linked = (t: string) => t
  .replace(/\[\[([a-z-]+)(?:\|([^\]]+))?\]\]/g, (_, id, as) => `<a href="/wrestlers/${id}/">${as ?? nameOf(id)}</a>`)
  .replace(/\{\{([a-z-]+)\|([^}]+)\}\}/g, '<a href="/promotions/$1/">$2</a>');

/** Sort by `date`; `when` is what's shown if there is no one day. `me` is the owner's own line. */
export interface Moment { date?: string; when?: string; title: string; text: string; me?: string }
export interface Era {
  id: string; pic: string; when: string; title: string; card: string; /** A promotion's logo, and whether it needs to be drawn in white */ logo?: string; white?: boolean;
  story: { head?: string; text: string[] }[];
  there?: { src: string; alt: string; text: string[]; me?: string };
  moments?: Moment[]; titles?: { belt: keyof typeof HISTORY; name: string; dates: string[]; mine?: string }; people?: string[];
}

/** The title changes an era page lists, read from the title history so the two can't disagree. */
export function changes(t: NonNullable<Era['titles']>) {
  const reigns = HISTORY[t.belt].reigns as { champion: string; date: string; event: string | null; place: string | null }[];
  return t.dates.map((date) => {
    const r = reigns.find((x) => x.date === date && x.champion !== 'Vacant');
    if (!r) throw new Error(`Eras: no ${t.belt} change on ${date}`);
    const id = ({ '"Stone Cold" Steve Austin': 'steve-austin', Mankind: 'mick-foley' } as Record<string, string>)[r.champion] ?? [...names].find(([, n]) => n === r.champion || n === r.champion.replace(/^The /, ''))?.[0];
    return { ...r, id, mine: date === t.mine };
  });
}

export const ERAS: Era[] = [
  {
    id: 'antenna', pic: 'antenna', when: '1980 to 1986', title: 'The antenna years',
    card: 'Portland, Vancouver, Stampede, the AWA and Bill Watts’ UWF, all over the air.',
    story: [
      { head: 'An antenna in Washington State', text: [
        'No cable, just an antenna. That meant Don Owen’s Portland show, All-Star Wrestling out of Vancouver, Stampede from Calgary and the {{wwf|WWF}} on weekends, with the [[junkyard-dog|Junkyard Dog]]. In 1985, Saturday Night’s Main Event came along on NBC.'] },
      { head: 'Verne Gagne’s AWA', text: [
        'The {{awa|AWA}} is where I first saw [[hulk-hogan]]. Verne Gagne and [[nick-bockwinkel]] were the champions, and the High Flyers, Greg Gagne and Jim Brunzell, were up against teams like Jesse “The Body” Ventura and Adrian Adonis, or Jerry Blackwell and Ken Patera.',
        'I stayed with it through the decade: [[rick-martel]], [[stan-hansen]], Larry Zbyszko, The Crusher, Baron Von Raschke and the Road Warriors. Then [[curt-hennig|Curt Hennig]], [[scott-hall]] and [[jerry-lawler]], the Midnight Rockers with a young [[shawn-michaels]] and Marty Jannetty, the original Midnight Express of Dennis Condrey and Randy Rose, and Badd Company, Paul Diamond and Pat Tanaka.'] },
      { head: 'The UWF in Massachusetts', text: [
        'Bill Watts turned {{mid-south|Mid-South into the UWF}} and I watched it over the air: [[terry-gordy]] and the Freebirds, [[steve-williams]], [[ted-dibiase|Ted DiBiase]] and [[sting|Sting]] just starting out, with Jim Ross on the call.'] },
    ],
  },
  {
    id: 'cable', pic: 'cable', when: '1987 to 1993', title: 'Cable, finally', logo: 'jcp-nwa', white: true,
    card: 'The Horsemen on TBS, Prime Time on USA, the AWA and World Class on ESPN.',
    story: [
      { head: 'Wrestling almost every night, in Vermont', text: [
        'Now there was wrestling almost every night. The {{jcp-nwa|NWA}} and the Four Horsemen on TBS, Gorilla Monsoon and Bobby Heenan hosting Prime Time Wrestling on USA, and the AWA and {{world-class|World Class}} on ESPN.'] },
    ],
  },
  {
    id: 'lucha', pic: 'lucha', when: '1994', title: 'Raw and lucha libre', logo: 'aaa',
    card: 'Raw in its second year, Hogan in WCW, and AAA in Spanish.',
    story: [
      { head: 'New channels, in Arizona', text: [
        'Raw was in its second year, [[hulk-hogan|Hogan]] signed with {{wcw|WCW}} and beat [[ric-flair|Flair]] that July, and Spanish-language TV brought me {{aaa|AAA}} and lucha libre.'] },
    ],
  },
  {
    id: 'monday-night-war', pic: 'nwo', when: '1995 to 2001', title: 'The Monday night war', logo: 'wcw', white: true,
    card: 'Nitro, the nWo, the cruiserweights, and Booker T, five-time WCW champion.',
    story: [
      { head: 'The first Nitro, from California', text: [
        'Nitro went live from the Mall of America on September 4, and [[lex-luger]] walked out on the first show. From then on, Monday had two channels.'] },
      { head: 'The nWo, back in Arizona', text: [
        '[[scott-hall|Hall]] came through the crowd in May, [[kevin-nash|Nash]] followed, and Hogan joined them in July. Over on Raw it was Austin 3:16. And WCW had the cruiserweights.'] },
    ],
  },
  {
    id: 'attitude', pic: 'attitude', when: '1997 to 2002', title: 'The Attitude Era', logo: 'wwf', white: true,
    card: 'Austin, McMahon, The Rock, Mankind. And my ticket to Raw.',
    story: [
      { text: [
        'I was in Arizona from the nWo through 2008, so this is where I watched the Attitude Era. In 1997 In Your House gave us Canadian Stampede, with [[bret-hart|Bret Hart]] and the Hart Foundation in Calgary, and Badd Blood, with the first Hell in a Cell and the debut of [[kane|Kane]].',
        'Then came [[steve-austin|Steve Austin]] against Mr. McMahon, [[the-rock|The Rock]], [[mick-foley|Mick Foley]], [[undertaker|The Undertaker]] and [[triple-h|Triple H]] with D-Generation X. [[matt-hardy|Matt]] and [[jeff-hardy|Jeff Hardy]], the Dudley Boyz, and [[edge|Edge]] and [[christian|Christian]] had the tables, ladders and chairs.'] },
    ],
    there: {
      src: '/about/raw-ticket-1999.webp', alt: 'Ticket stub: Western Union presents “Raw Is War”, TCC Arena, Tuesday, January 26, 1999, 7:30 pm, section 218, row P, seat 2, $19',
      text: ['January 26, 1999. Raw came to the Tucson Convention Center and I had a seat in section 218 for nineteen dollars. [[triple-h|Triple H]] beat [[kane|Kane]] in a steel cage. It aired the next Monday, February 1.',
        'Before that taping, in the same building, [[mick-foley|Mankind]] beat [[the-rock|The Rock]] for the WWF title in an empty arena. It aired that Sunday as Halftime Heat.'],
      me: 'OMG, Halftime Heat! I watched it live on TV with a Bud Light in hand!',
    },
    moments: [
      { date: '1997-09-22', title: 'The Stunner on McMahon', text: 'Raw’s first night at Madison Square Garden. [[steve-austin|Austin]] drops the boss, and the feud that carries the era is on.', me: 'Stunners on McMahon! Oh hell yeah!' },
      { date: '1997-10-05', title: 'The first Hell in a Cell', text: '[[shawn-michaels|Shawn Michaels]] and [[undertaker|The Undertaker]] at Badd Blood, until [[kane|Kane]] shows up for the first time.' },
      { date: '1997-11-09', title: 'Montreal', text: '[[shawn-michaels|Michaels]] leaves Survivor Series with the title and [[bret-hart|Bret Hart]] leaves the company.' },
      { date: '1998-06-28', title: 'Off the top of the Cell', text: 'King of the Ring. [[undertaker|The Undertaker]] throws [[mick-foley|Mankind]] off the cell, and then through it.' },
      { date: '1999-03-22', title: 'The beer truck', text: 'Albany, the last Raw before WrestleMania XV. [[steve-austin|Austin]] drives a beer truck to the ring and hoses down [[the-rock|The Rock]] and the McMahons.', me: '“Stone Cold! Stone Cold! Stone Cold!” Jim Ross yelled!' },
      { when: 'All era long', title: 'The Rock on the microphone', text: '[[the-rock|The Rock]] could end a conversation before the other guy got his name out.', me: 'The Rock telling other wrestlers, “It doesn’t matter who you are!”' },
      { date: '2000-08-27', title: 'Tables, ladders and chairs', text: '[[edge|Edge]] and [[christian|Christian]], the [[jeff-hardy|Hardys]] and the Dudleys at SummerSlam, in the first TLC match.' },
      { date: '2001-04-01', title: 'WrestleMania X-Seven', text: '[[steve-austin|Austin]] beats [[the-rock|The Rock]] in Houston, about a week after the WWF bought WCW.' },
    ],
    titles: { belt: 'wwe-championship', name: 'WWF Championship', mine: '1999-01-26', dates: ['1997-11-09', '1998-03-29', '1998-06-28', '1998-11-15', '1998-12-29', '1999-01-26', '1999-03-28', '2000-01-03', '2000-06-25', '2000-10-22', '2001-04-01', '2001-12-09'] },
    people: ['steve-austin', 'the-rock', 'mick-foley', 'undertaker', 'triple-h', 'kane', 'shawn-michaels', 'kurt-angle', 'jeff-hardy', 'edge'],
  },
  {
    id: 'iwa-mid-south', pic: 'iwams', when: 'The 2000s', title: 'IWA Mid-South',
    card: 'Punk, Hero and Cabana before the world knew them.',
    story: [
      { text: [
        'Still in Arizona, and a lot of {{iwa-ms|IWA Mid-South}}. This is where I saw the future stars. [[cm-punk|CM Punk]] won the heavyweight title there in 2001, lost it to [[eddie-guerrero|Eddie Guerrero]] for one night in 2002, and traded it with Colt Cabana and Chris Hero. In February 2003 Hero pinned Punk in a match that went over ninety minutes.',
        '[[aj-styles|AJ Styles]] held that title too, and so did Jerry Lynn, Petey Williams, Jimmy Jacobs and [[eddie-kingston|Eddie Kingston]]. Matt Sydal was light heavyweight champion, and in 2005 so was a kid named Tyler Black. You know him as [[seth-rollins|Seth Rollins]].'] },
    ],
  },
  {
    id: 'ring-of-honor', pic: 'roh', when: '2002 on', title: 'Ring of Honor', logo: 'roh', white: true,
    card: 'All of it, from Low Ki to Nigel McGuinness.',
    story: [
      { text: [
        'I watched all of {{roh|Ring of Honor}}. The first show was in Philadelphia on February 23, 2002, and Low Ki beat [[bryan-danielson|Bryan Danielson]] and Christopher Daniels in the main event. Amazing Red and [[aj-styles|AJ Styles]] won the tag titles in 2003.',
        '[[samoa-joe|Samoa Joe]] was champion for 645 days, still the record, and went sixty minutes with [[cm-punk|CM Punk]] twice in 2004. [[austin-aries|Austin Aries]] ended the reign. Then came the Summer of Punk in 2005, when Punk won the title and threatened to take it to WWE. That October, Joe faced Kenta Kobashi in New York.',
        'In 2006 there was the war with {{czw|CZW}}, the Dragon Gate six-man tag in Chicago Ridge that got five stars from Dave Meltzer, and [[nigel-mcguinness|Nigel McGuinness]] against Danielson in Liverpool, with the World and Pure titles both on the line. Nigel won the World title in 2007 and held it for 545 days.',
        'And the names kept coming: Homicide, [[jay-briscoe|Jay]] and [[mark-briscoe|Mark Briscoe]], [[claudio-castagnoli|Claudio Castagnoli]], El Generico, Kevin Steen (now [[kevin-owens|Kevin Owens]]), Tyler Black and [[adam-cole|Adam Cole]].'] },
    ],
  },
  {
    id: 'bullet-club', pic: 'njpw', when: '2013 to 2018', title: 'Bullet Club',
    card: 'New Japan, from day one to the Firing Squad with Haku.',
    story: [
      { text: [
        'I’ve watched {{njpw|New Japan}} since Bullet Club started on May 3, 2013: Prince Devitt (now [[finn-balor|Finn Bálor]]), [[karl-anderson|Karl Anderson]], Bad Luck Fale and [[tama-tonga|Tama Tonga]]. The Young Bucks, [[matt-jackson|Matt]] and [[nick-jackson|Nick Jackson]], and [[doc-gallows|Doc Gallows]] joined before the year was out.',
        'In April 2014 [[aj-styles|AJ Styles]] walked in, and a month later he beat [[kazuchika-okada|Kazuchika Okada]] for the IWGP Heavyweight title. [[kenny-omega|Kenny Omega]] took over in January 2016 and won the G1 Climax that year. He lost to Okada at Wrestle Kingdom in 2017, then beat him for the title in June 2018.',
        'On July 7, 2018, at the Cow Palace, Omega beat [[cody-rhodes|Cody]] to keep it. Then Tama Tonga, Tanga Loa and their father, Haku, turned on Omega and the Young Bucks. That was the Firing Squad.'] },
    ],
  },
  {
    id: 'today', pic: 'today', when: '2008 to today', title: 'Everything at once', logo: 'aew',
    card: 'Oregon, fiber, and more wrestling than one person can watch.',
    story: [
      { text: [
        'I went from cable to fiber, and from {{tna|TNA}} on Spike to {{aew|AEW}}.'] },
    ],
  },
];
