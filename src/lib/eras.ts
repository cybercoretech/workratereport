// The eras the owner lived through: the cards on the About page and the page behind each one.
// The memories are theirs (quotes are their words, never invented); dates and results are checked.
import { getCollection } from 'astro:content';
import EARLY from '../data/early.json';
import HISTORY from '../data/title-history.json';
import PHOTOS from '../data/era-photos.json';
import type { Photo } from './facts';

const names = new Map((await getCollection('wrestlers')).map((w) => [w.id, w.data.name]));
export const nameOf = (id: string) => { const n = names.get(id); if (!n) throw new Error(`Eras: no wrestler page for "${id}"`); return n; };
/** [[ric-flair]] or [[ric-flair|Flair]] = a wrestler's page; {{awa|the AWA}} = a promotion's page. */
export const linked = (t: string) => t
  .replace(/\[\[([a-z-]+)(?:\|([^\]]+))?\]\]/g, (_, id, as) => `<a href="/wrestlers/${id}/">${as ?? nameOf(id)}</a>`)
  .replace(/\{\{([a-z-]+)\|([^}]+)\}\}/g, '<a href="/promotions/$1/">$2</a>');

/** Free photos for these pages: scripts/fetch-tribute-photos.mjs --eras. */
export const eraPhoto = (id: string): Photo => {
  const p = (PHOTOS as Record<string, Photo>)[id];
  if (!p) throw new Error(`Eras: no photo "${id}"`);
  return p;
};
export const allEraPhotos = () => Object.values(PHOTOS as Record<string, Photo>);

/** Sort by `date`; `when` is what's shown if there is no one day. `me` is the owner's own line. */
export interface Moment { date?: string; when?: string; title: string; text: string; me?: string; pic?: Pic }
export interface Pic { id: string; alt: string }
export interface Titles { belt: keyof typeof HISTORY; name: string; dates: string[]; mine?: string }
/** One person's own part of an era. `id` is their wrestler page, if they have one. */
export interface Star { id?: string; name: string; tag: string; text: string[]; me?: string; pic?: Pic }
export interface Era {
  id: string; pic: string; /** The photo `pic` was made from, if it is one */ cover?: string; when: string; title: string; card: string; /** A promotion's logo, and whether it needs to be drawn in white */ logo?: string; white?: boolean; /** Black letters with white details: swap the two */ flip?: boolean;
  story: { head?: string; text: string[] }[];
  there?: { src: string; alt: string; text: string[]; me?: string };
  /** The person at the center of it, start to finish. */
  lead?: { id: string; title: string; short: string; intro: string[]; steps: Moment[] };
  stars?: Star[]; women?: Star[]; gallery?: Pic[]; matches?: Moment[]; moments?: Moment[]; titles?: Titles[]; people?: string[];
}

/** The day an era opens to everyone, or nothing if it's open. New pages go in data/early.json for a week: { "ecw": "2027-01-10T00:00:00-08:00" }. */
export const opens = (era: Era) => {
  const at = (EARLY as Record<string, string>)[era.id];
  return at && Date.parse(at) > Date.now() ? new Date(at).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: 'long', day: 'numeric' }) : undefined;
};

/** The title changes an era page lists, read from the title history so the two can't disagree. */
export function changes(t: Titles) {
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
    id: 'ecw', pic: 'ecw', cover: 'ecw-heyman', when: '1993 to 2001', title: 'ECW', logo: 'ecw', flip: true,
    card: 'Paul E., The Franchise, Sabu, Sandman, Dreamer and RVD.',
    story: [
      { text: [
        'You can’t tell this story without {{ecw|ECW}} and Paul E. A small promotion out of Philadelphia threw down a world title, called itself Extreme, and gave a home to people the big companies didn’t know what to do with.',
        'So many awesome talents came through: Cactus Jack, [[eddie-guerrero|Eddie Guerrero]], Dean Malenko, [[chris-jericho|Chris Jericho]], [[rey-mysterio|Rey Mysterio]], the Dudley Boyz, the Eliminators, the Gangstas, Jerry Lynn, Tajiri, Super Crazy, Lance Storm and Justin Credible.'] },
    ],
    lead: {
      id: 'paul-e', title: 'Paul E., from the Bronx to the end of ECW', short: 'Paul E.',
      intro: ['Paul Heyman was born in the Bronx in 1965. His father was a lawyer who served in the Navy in World War II. His mother survived the Łódź Ghetto, Auschwitz and Bergen-Belsen. He has spoken with pride about both of them and about being Jewish.',
        'On camera he became Paul E. Dangerously: loud, obnoxious, a phone in his hand, and impossible to ignore. Off camera he was already working out how to run a wrestling show.'],
      steps: [
        { date: '1978', when: 'Age 13', title: 'The kid with the camera', text: 'He starts photographing wrestling in New York City, and puts out his own newsletter, The Wrestling Times Magazine.' },
        { date: '1980', when: '1980, age 14', title: 'Backstage at the Garden', text: 'He gets in touch with the WWF’s parent company, calls himself a photojournalist, and lands a press pass to Madison Square Garden.' },
        { date: '1985', when: '1985, age 19', title: 'Studio 54', text: 'He goes from photographer to promoter at the club and puts on Wrestle Party ’85 there. [[bam-bam-bigelow|Bam Bam Bigelow]] makes his debut, and [[ric-flair|Ric Flair]] and [[dusty-rhodes|Dusty Rhodes]] show up.' },
        { date: '1987-01-02', title: 'He becomes a manager', text: 'His first night managing, with a push from Bigelow. A month later in Florida he takes the name Paul E. Dangerously, from the Michael Keaton movie Johnny Dangerously. The mobile phone becomes his trademark, and sometimes his weapon.' },
        { date: '1987-06', when: 'The late 1980s', title: 'Memphis, the AWA and Alabama', text: 'He feuds with [[jerry-lawler|Jerry Lawler]] in Memphis, takes the original Midnight Express to the {{awa|AWA}}, and learns to book beside Eddie Gilbert in Alabama.' },
        { date: '1988', when: '1988', title: 'Midnight against Midnight', text: 'In {{jcp-nwa|Jim Crockett Promotions}} his Midnight Express, Dennis Condrey and Randy Rose, go after Jim Cornette’s, [[bobby-eaton|Bobby Eaton]] and Stan Lane. Then he moves to the desk and calls matches on TBS with Jim Ross.' },
        { date: '1991', when: '1991 to 1992', title: 'The Dangerous Alliance', text: '[[rick-rude|Rick Rude]], [[arn-anderson|Arn Anderson]], [[bobby-eaton|Bobby Eaton]], Larry Zbyszko and a young [[steve-austin|Steve Austin]], all with Paul E. doing the talking. It’s a big part of {{wcw|WCW}} for all of 1992.' },
        { date: '1993-01', when: 'Early 1993', title: 'Out of WCW', text: 'He clashes with the new boss, Bill Watts, and he’s gone. He sues the company, and it’s settled out of court.' },
        { date: '1993-09', when: 'September 1993', title: 'He takes over in Philadelphia', text: 'He joins Tod Gordon’s Eastern Championship Wrestling to help people with their characters and promos. When Eddie Gilbert leaves, Paul E. gets the book. He’s 28.' },
        { date: '1994-08-27', title: 'Eastern becomes Extreme', text: 'Only three people know what [[shane-douglas|Shane Douglas]] is about to do with the NWA title: Douglas, Gordon and Paul E. Soon the E stands for Extreme.' },
        { date: '1995-05', when: 'May 1995', title: 'It’s all his', text: 'He buys out Gordon and owns ECW. That fall he hires an injured [[steve-austin|Steve Austin]] just to talk. Austin credits him as the man who taught him to cut a promo.' },
        { date: '1997-04-13', title: 'Pay-per-view, at last', text: 'After about a year and a half of asking, ECW gets on pay-per-view with Barely Legal.', pic: { id: 'ecw-heyman', alt: 'Paul Heyman in a black leather jacket and cap, talking to the crowd from the ring with a microphone' } },
        { date: '1999-08', when: 'August 1999', title: 'National TV', text: 'ECW on TNN starts. The show does well, but there’s hardly any money behind it, and the big companies keep signing his people away.' },
        { date: '2001-01-13', title: 'The last show', text: 'TNN is gone and nobody else picks ECW up. The final show is in Pine Bluff, Arkansas. Paul E. is calling Raw with Jim Ross by March, and ECW closes in April. The bankruptcy papers list $8.9 million owed, a lot of it to the wrestlers.' },
        { date: '2024-04', when: 'April 2024', title: 'Hall of Fame', text: 'He goes into the WWE Hall of Fame during WrestleMania weekend, back in Philadelphia.' },
      ],
    },
    stars: [
      { id: 'shane-douglas', name: 'Shane Douglas', tag: 'The Franchise', text: [
        'Four times ECW champion, and the voice of the place. He held the world title for 385 days in his second run and 406 in his last, still the longest in ECW.',
        'Douglas started the Triple Threat in 1995 with Dean Malenko. The later version put him with Chris Candido and [[bam-bam-bigelow|Bam Bam Bigelow]], and with Francine at his side.'],
        me: 'The Franchise of ECW and one of the best heels of all time! Forget Dean Douglas.' },
      { id: 'sabu', name: 'Sabu', tag: 'Homicidal, suicidal, genocidal', text: [
        'Tables, chairs and no fear at all. In 1993 he held the World and TV titles at the same time. In 1997 he tore his arm open on barbed wire, asked for tape, wrapped it up and kept going.',
        'His wars with [[taz|Taz]] and [[terry-funk|Terry Funk]] are ECW history, and so is his team with [[rob-van-dam|Rob Van Dam]].'], pic: { id: 'ecw-sabu', alt: 'Sabu walking past the fans at the rail after a match, blood on his face' } },
      { id: 'the-sandman', name: 'The Sandman', tag: 'Beer, a cigarette and a Singapore cane', text: [
        'He started out as a surfer in a wet suit. Then he lit a cigarette, picked up a cane and became ECW itself. Five times champion, a record, and he came to the ring through the crowd with Metallica’s “Enter Sandman” playing.',
        'With [[raven|Raven]] it got personal: Raven turned Sandman’s own son, Tyler, against him.'], pic: { id: 'ecw-sandman-dreamer', alt: 'The Sandman and Tommy Dreamer posing in the ring in front of the crowd' } },
      { id: 'tommy-dreamer', name: 'Tommy Dreamer', tag: 'The heart and soul of ECW', text: [
        'He lost a caning match to Sandman in 1994, took his ten lashes, and asked for another. That was the night the crowd started to love him.',
        'Then came [[raven|Raven]], two and a half years of losing to him, and beautiful Beulah, who left Raven for Dreamer.'], pic: { id: 'ecw-dreamer', alt: 'Tommy Dreamer driving Justin Credible to the mat in front of an ECW banner' } },
      { id: 'rob-van-dam', name: 'Rob Van Dam', tag: 'The Whole F’n Show', text: [
        'He beat [[bam-bam-bigelow|Bigelow]] for the TV title on April 4, 1998, and held it for 700 days. Nobody beat him for it: he got hurt and had to give it up.',
        'He was never ECW World champion in the original company. That came in 2006: he beat [[john-cena|John Cena]] for the WWE title at One Night Stand, and two days later Paul E. handed him the revived ECW title too.'],
        me: '“RVD 420 says I just smoked your ass!” I loved that.', pic: { id: 'ecw-rvd', alt: 'Rob Van Dam with his arms out, wearing the ECW Television title' } },
      { id: 'taz', name: 'Taz', tag: 'The Human Suplex Machine', text: [
        'The Tazmaniac dropped the act, picked up an orange towel and started throwing people. He called out [[sabu|Sabu]] for more than a year before they finally met at Barely Legal. World champion for 252 days in 1999.'], pic: { id: 'ecw-taz-sabu', alt: 'Taz throwing Sabu with a suplex' } },
      { id: 'raven', name: 'Raven', tag: 'Quoth the Raven, nevermore', text: [
        'He showed up in January 1995 with a grudge against [[tommy-dreamer|Dreamer]] and a flock of misfits, the Nest. Two world titles, and for two and a half years Dreamer couldn’t beat him one on one, until Raven’s last night.'] },
      { id: 'terry-funk', name: 'Terry Funk', tag: 'The legend who came to help', text: [
        'A former NWA champion who was ECW champion too by the end of 1993. At 52 he won it again, in the main event of the first pay-per-view.'] },
      { name: 'Mike Awesome', tag: 'A giant who could fly', text: [
        'A man that size had no business diving over the top rope, and he did it every night. Twice ECW World champion, with [[taz|Taz]] and Masato Tanaka on the other end of his best matches.'], pic: { id: 'ecw-awesome-dive', alt: 'Mike Awesome in the air, diving over the top rope to the floor' } },
      { name: 'New Jack', tag: 'The Gangstas', text: [
        'He came out with a trash can full of weapons, and his music never stopped playing. He and Mustafa beat the Eliminators for the tag titles in August 1996.'], pic: { id: 'ecw-new-jack', alt: 'New Jack in a No Limit shirt, standing beside a trash can' } },
    ],
    women: [
      { name: 'Francine', tag: 'The Head Cheerleader', text: [
        'She was selling life insurance when she saw a commercial for ECW’s wrestling school and signed up. She led the Pitbulls to the tag titles in September 1995, then crossed them in July 1996 to stand with [[shane-douglas|Shane Douglas]]. The Pitbulls answered by powerbombing her through a table.',
        'She was in his corner until he left in 1999, and she got in the ring too, with Douglas against Dreamer and Beulah through late 1996 and into 1997.'], pic: { id: 'ecw-francine', alt: 'Francine with Chris Candido at an ECW show in 1998' } },
      { name: 'Beulah McGillicutty', tag: 'The girl from summer camp', text: [
        'She came in with [[raven|Raven]] to get even with [[tommy-dreamer|Dreamer]], and left with Dreamer. She took piledrivers and hit moonsaults. In September 1997 she beat Bill Alfonso in a match Paul E. called one of the most brutal in ECW history.',
        'She and Dreamer got married for real in 2002.'] },
      { name: 'Kimona Wanalaya', tag: 'Raven’s new girl', text: [
        'Her first night was January 27, 1996, and [[raven|Raven]] won the world title with her beside him. In April she grabbed the microphone, told Dreamer she was the one seeing Beulah, and kissed her in the middle of the ring. Nobody in wrestling was doing that story in 1996.'] },
      { name: 'Dawn Marie', tag: 'The three-week job that lasted', text: [
        'She arrived in August 1998 for a three-week job with Lance Storm and was so good that Paul E. gave her a contract. She managed the Impact Players, Storm and Justin Credible, called matches on TNN, and stayed until ECW closed.'], pic: { id: 'ecw-dawn-marie', alt: 'Dawn Marie smiling, in a white crochet top' } },
    ],
    matches: [
      { date: '1994-02-05', title: 'Terry Funk, Shane Douglas and Sabu', text: 'The Night the Line Was Crossed. A three-way for the title goes sixty minutes to a draw, and people start talking about a little promotion in Philadelphia.' },
      { date: '1995-08-26', title: 'Eddie Guerrero and Dean Malenko', text: 'Two out of three falls, on the last night in ECW for both. It ends in a draw, and the fans say goodbye.' },
      { date: '1997-04-13', title: 'Taz and Sabu', text: 'Barely Legal, more than a year in the making. [[taz|Taz]] makes [[sabu|Sabu]] give up.' },
      { date: '1997-04-13', title: 'Terry Funk and Raven', text: 'The first pay-per-view main event. [[terry-funk|Funk]] beats [[raven|Raven]] and is a world champion again.' },
      { date: '1997-08-09', title: 'Sabu and Terry Funk, Born to be Wired', text: 'Barbed wire instead of ropes. [[sabu|Sabu]] wins the title with his arm taped shut. He needed about 100 stitches.' },
      { date: '1998-08', when: 'August 1998', title: 'Masato Tanaka and Mike Awesome', text: 'Heat Wave. The big man hits him with everything, and Tanaka keeps getting up and wins.' },
      { date: '1999-05', when: '1999', title: 'Rob Van Dam and Jerry Lynn', text: 'Hardcore Heaven, no time limit. [[rob-van-dam|RVD]] keeps the TV title, and it’s so good that Paul E. puts it on TV.' },
      { date: '1999-09-19', title: 'Taz, Mike Awesome and Masato Tanaka', text: 'Anarchy Rulz. Awesome walks in unannounced, and leaves with the title.' },
      { date: '2000-03-12', title: 'Dusty Rhodes and Steve Corino', text: 'Living Dangerously. The “King of Old School” gets old school: a bloody bullrope match, and [[dusty-rhodes|Dusty]] wins it.' },
    ],
    moments: [
      { date: '1994-08-27', title: 'The Franchise throws down the NWA title', text: '[[shane-douglas|Shane Douglas]] wins a tournament for the NWA World title, throws the belt to the mat and calls the NWA a dead promotion. He picks up the ECW belt and declares that one the world title.' },
      { date: '1994-11', when: 'Late 1994', title: 'Sandman goes blind', text: 'In an “I Quit” match with [[tommy-dreamer|Dreamer]], a lit cigarette goes in [[the-sandman|Sandman]]’s eye. Dreamer drops everything to help him, and the whole locker room runs out. It was all part of the story.' },
      { date: '1995-09', when: 'Fall 1995', title: 'Steve Austin finds his voice', text: 'Fired by WCW and too hurt to wrestle, [[steve-austin|Austin]] picks up a microphone. He makes fun of the Hulkster, and turns Nitro into “Monday NyQuil, where the big boys play with each other.” Stone Cold starts here.' },
      { date: '1996-01', when: 'January 1996', title: '“I’m pregnant”', text: 'Beulah tells [[raven|Raven]] she’s having a baby, and that it’s [[tommy-dreamer|Dreamer]]’s. She walks out with Dreamer. It turned out there was no baby.' },
      { date: '1996-02-03', title: 'The Eliminators take the tag titles', text: 'Saturn and Kronus beat [[mick-foley|Cactus Jack]] and Mikey Whipwreck, the first of three title wins.' },
      { date: '1996-10-26', title: 'Raven goes too far', text: 'High Incident. The Nest ties [[the-sandman|Sandman]] to a cross. [[kurt-angle|Kurt Angle]], there as a guest, cuts ties with ECW, and Paul E. sends [[raven|Raven]] out to apologize to the crowd.' },
      { date: '1997-02-24', title: 'ECW invades Raw', text: 'Sandman, Dreamer, Taz and the rest take over the Manhattan Center. [[tommy-dreamer|Dreamer]] wrestles with Beulah in his corner, and Paul E. argues with [[jerry-lawler|Jerry Lawler]] at the desk.' },
      { date: '1997-06', when: 'June 1997', title: 'Dreamer finally beats Raven', text: 'Loser leaves town at Wrestlepalooza, and [[tommy-dreamer|Dreamer]] wins at last. He barely gets to enjoy it before Lawler, [[sabu|Sabu]] and [[rob-van-dam|RVD]] jump him.' },
      { date: '1997-10-17', title: 'Look who’s here: Rick Rude', text: '[[rick-rude|Rick Rude]], five years after the Dangerous Alliance. ECW was full of nights like that, when somebody you never expected came through the curtain.', pic: { id: 'ecw-rude', alt: 'Rick Rude in an ECW ring on October 17, 1997' } },
      { date: '2000-04-13', title: 'A WWF wrestler beats a WCW wrestler for the ECW title', text: 'Mike Awesome turns up on Nitro while he’s still ECW champion. Three days later [[taz|Taz]], by then in the WWF, comes back for one night in Indianapolis and takes the belt off him.', pic: { id: 'ecw-awesome', alt: 'Mike Awesome in the ring, staring down the crowd' } },
      { date: '2000-04-22', title: 'Tommy Dreamer, champion for half an hour', text: 'The man who never wanted a title beats Taz for the big one at CyberSlam. Thirty minutes later Justin Credible takes it.' },
    ],
    titles: [
      { belt: 'ecw-world', name: 'ECW World title', dates: ['1994-03-26', '1995-04-15', '1996-01-27', '1997-04-13', '1997-08-09', '1997-11-30', '1999-01-10', '1999-09-19', '2000-04-13', '2000-04-22', '2000-11-05', '2001-01-07'] },
      { belt: 'ecw-tv', name: 'ECW TV title', dates: ['1995-04-08', '1996-06-22', '1996-07-13', '1997-06-07', '1998-03-01', '1998-04-04'] },
      { belt: 'ecw-tag', name: 'ECW Tag Team titles', dates: ['1996-02-03', '1996-08-03', '1996-12-20', '1997-04-13', '1998-06-27'] },
    ],
    gallery: [
      { id: 'ecw-rvd-frog-splash', alt: 'Rob Van Dam folded up in midair on a Five-Star Frog Splash, with a camera flash going off below him' },
      { id: 'ecw-sabu-moonsault', alt: 'Sabu springing off the ropes into a moonsault on Rhino' },
      { id: 'ecw-sabu-table', alt: 'Sabu in the air above Rhino, with a table leaning in the corner' },
    ],
    people: ['shane-douglas', 'sabu', 'the-sandman', 'tommy-dreamer', 'rob-van-dam', 'taz', 'raven', 'terry-funk', 'bam-bam-bigelow', 'mick-foley'],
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
    titles: [{ belt: 'wwe-championship', name: 'WWF Championship', mine: '1999-01-26', dates: ['1997-11-09', '1998-03-29', '1998-06-28', '1998-11-15', '1998-12-29', '1999-01-26', '1999-03-28', '2000-01-03', '2000-06-25', '2000-10-22', '2001-04-01', '2001-12-09'] }],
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
