#!/usr/bin/env python3
"""Reads championship histories from Wikipedia's tables into src/data/title-history.json.

    python3 scripts/fetch_title_history.py [--fresh] [title-id ...]

No ids = the missing titles. Pages are kept in node_modules/.cache; --fresh reads them again.

Titles are listed in src/data/title-picks.json. Only facts are kept: champion, date,
event, place and length of reign. Wikipedia's written notes are never copied.
Standard library only. One request at a time, slowly.
"""
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import unicodedata
import urllib.request
from datetime import datetime, timedelta
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PICKS, OUT = ROOT / 'src/data/title-picks.json', ROOT / 'src/data/title-history.json'
CACHE = ROOT / 'node_modules/.cache/title-history'
UA = {'User-Agent': 'title-history-check/1.0'}
VOID = {'br', 'img', 'hr', 'link', 'meta', 'input', 'wbr', 'col'}
TODAY = datetime.now().strftime('%Y-%m-%d')
RECENT = (datetime.now() - timedelta(days=45)).strftime('%Y-%m-%d')
# MLW tapes months before it airs, and Wikipedia lists the change on the taping day.
TAPES = {'mlw': (datetime.now() - timedelta(days=270)).strftime('%Y-%m-%d')}
SKIP = {'style', 'script', 'sup'}
# Dates Wikipedia has wrong, checked on the promotion's own site: (title, number) -> date.
FIX = {('ajpw-gaora', 35): '2026-11-03'}  # all-japan.co.jp/champ/
# Changes Wikipedia's table is missing, added after its last row when that row is older.
EXTRA = {'czw-tag': [  # czwrestling.com/roster/ (vacant) and Wikipedia's "2026 in professional wrestling"
    {'no': 74, 'champion': 'Post Game (Mike Walker and Vinny Tallota)', 'date': '2026-02-28', 'reign': 3, 'event': 'CZW Blacklight', 'place': None, 'days': 119},
    {'no': None, 'champion': 'Vacant', 'date': '2026-06-27'}],
    # New Year's Eve 2026, from all-japan.co.jp/champ/ and noah.co.jp. Skipped once Wikipedia has them.
    'ajpw-tag': [{'no': 105, 'champion': 'Suwama and Go Shiozaki', 'date': '2026-12-31', 'reign': 1, 'event': 'Zennichi Omisoka 2026', 'place': 'Tokyo, Japan', 'days': None}],
    'ajpw-triple-crown': [{'no': 77, 'champion': 'Yuma Aoyagi', 'date': '2026-12-31', 'reign': 3, 'event': 'Zennichi Omisoka 2026', 'place': 'Tokyo, Japan', 'days': None}],
    'ghc-heavy': [{'no': 52, 'champion': 'Kaito Kiyomiya', 'date': '2026-12-31', 'reign': 4, 'event': 'The New Year Eve 2026', 'place': 'Yokohama, Japan', 'days': None}]}

# Rows Wikipedia has wrong or missing, checked against wrestling-titles.com, Cagematch and the page's own
# day counts: title -> {(date, champion): new values, or None to add the row}.
CHECKED = {
    'iwams-heavy': {('2003-06-12', 'Chris Hero'): {'date': '2003-07-12'}, ('2007-12-17', 'Eddie Kingston'): {'date': '2007-12-07'},
                    ('1997-04-03', 'Tower Of Doom'): {'champion': 'Tower of Doom', 'event': 'IWA Crowning of a Champion'}},
    'iwams-tag': {('2022-05-20', 'GK Fam (Prima Donny and Piper)'): None},
    'iwams-womens': {('2005-01-05', 'Ariel'): {'date': '2005-01-15'}},
    'iwams-junior': {('2019-05-28', 'Project Monix'): {'date': '2019-05-16'}, ('2019-06-20', 'Aaron Williams'): {'date': '2019-05-23'}},
    'iwams-light': {('1997-08-01', 'Tarek the Great'): {'date': '1997-08-14'}, ('2003-03-11', 'Nate Webb'): {'date': '2003-01-11'},
                    ('1996-10-17', 'El Perro (Tarek The Great)'): {'champion': 'El Perro'}},
    'iwams-deathmatch': {('2008-06-21', 'Jesse James vs CM Punk'): {'champion': 'Devon Moore'}},  # a prank edit
}
COUNT_DAYS = ('uwfa-', 'iwams-')  # lengths are counted from the dates, not copied


def checked(id, rows):
    for (date, who), new in CHECKED.get(id, {}).items():
        if new is None:
            row = {'no': 46, 'champion': who, 'date': date, 'reign': 2, 'event': None, 'place': 'Summit, Illinois', 'days': None}
        else:
            row = next(r for r in rows if (r['date'], r['champion']) == (date, who))
            rows.remove(row)
            row |= new
        # Back in by date, before anything later. A year on its own ("1996") keeps its place.
        at = next((i for i, r in enumerate(rows) if len(r['date']) == 10 and (r['date'], r['champion'] != 'Vacant') > (row['date'], True)), len(rows))
        rows.insert(at, row)
    if id.startswith(COUNT_DAYS):
        for r in rows:
            if 'days' in r:
                r['days'] = None
        # Won on the last show: "retired" the same day is not a reign of zero days.
        if len(rows) > 1 and rows[-1]['champion'] == 'Vacant' and rows[-1]['date'] == rows[-2]['date']:
            rows.pop()
    return rows


class Tables(HTMLParser):
    """Every table as rows of (text, is_header, rowspan, colspan)."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables, self.stack, self.skip = [], [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if self.skip or tag in SKIP or 'display:none' in (a.get('style') or '').replace(' ', ''):
            if tag not in VOID:
                self.skip.append(tag)
            return
        if tag == 'table':
            self.stack.append({'rows': [], 'cell': None})
        elif self.stack:
            t = self.stack[-1]
            if tag == 'tr':
                t['rows'].append([]); t['cell'] = None
            elif tag in ('td', 'th') and t['rows']:
                n = lambda k: int(re.sub(r'\D', '', a.get(k) or '1') or 1)
                t['cell'] = [[], tag == 'th', n('rowspan'), n('colspan')]
                t['rows'][-1].append(t['cell'])
            elif tag in ('br', 'li', 'p', 'div') and t['cell']:
                t['cell'][0].append('\n')

    def handle_endtag(self, tag):
        if self.skip:
            if tag in self.skip:
                while self.skip.pop() != tag:
                    pass
            return
        if tag == 'table' and self.stack:
            self.tables.append(self.stack.pop()['rows'])

    def handle_data(self, data):
        if not self.skip and self.stack and self.stack[-1]['cell']:
            self.stack[-1]['cell'][0].append(data)


def grid(rows):
    """Spread rowspans and colspans so every row has every column."""
    out, hang = [], {}
    for r in rows:
        line, cells, c = {}, iter(r), 0
        cell = next(cells, None)
        while cell is not None or any(k >= c for k in hang):
            if c in hang:
                left, val = hang[c]
                line[c] = val
                hang.pop(c)
                if left > 1:
                    hang[c] = (left - 1, val)
                c += 1
                continue
            if cell is None:
                c += 1
                continue
            text = re.sub(r'[ \t\xa0]+', ' ', ''.join(cell[0])).strip()
            for i in range(cell[3]):
                line[c] = (text, cell[1], cell[3])
                if cell[2] > 1:
                    hang[c] = (cell[2] - 1, line[c])
                c += 1
            cell = next(cells, None)
        out.append(line)
    return out


def tidy(s):
    s = re.sub(r'\[[^\]]*\]|[†‡§♠♦*#^]+', '', s)
    return re.sub(r'\s*\n\s*', ' ', re.sub(r'\s+([,.)])', r'\1', s)).strip(' ,')


def day(s):
    s = tidy(s)
    for pat, fmt, out in ((r'[A-Z][a-z]+ \d{1,2}, \d{4}', '%B %d, %Y', '%Y-%m-%d'), (r'\d{1,2} [A-Z][a-z]+ \d{4}', '%d %B %Y', '%Y-%m-%d'),
                          (r'[A-Z][a-z]+ \d{4}', '%B %Y', '%Y-%m'), (r'\b\d{4}\b', '%Y', '%Y')):
        m = re.search(pat, s)
        if m:
            for f in (fmt, fmt.replace('%B', '%b')):
                try:
                    return datetime.strptime(m[0], f).strftime(out)
                except ValueError:
                    pass
    return None


def names(cell):
    """'The Bar\n(Cesaro and Sheamus)' -> 'The Bar (Cesaro and Sheamus)'."""
    s = tidy(cell)
    return re.sub(r'\s*\(\d+\)', '', re.sub(r'\(\s+', '(', s))


def reigns(rows):
    g = grid(rows)
    head = {}
    for line in g[:4]:
        if not line or not all(c[1] for c in line.values()):
            continue
        for i, (t, _, span) in line.items():
            k = tidy(t).lower().rstrip(':')
            for key, words in (('no', ('no.', 'no', '#')), ('champion', ('champion', 'champions', 'wrestler', 'wrestlers', 'team')), ('date', ('date', 'date won')),
                               ('event', ('event',)), ('place', ('location', 'place')), ('reign', ('reign', 'times')), ('days', ('days', 'days held'))):
                if k in words:
                    head.setdefault(key, i)
    if not {'champion', 'date'} <= set(head):
        return []
    out = []
    for line in g:
        get = lambda k: line.get(head.get(k, -1), ('', False, 1))
        who, when = get('champion'), day(get('date')[0])
        if not when or who[2] > 3 or not who[0]:
            continue
        # No spoilers: a taped change stays out until the day it airs.
        if when > TODAY[:len(when)] or re.match(r'TB[AD]\b', who[0]):
            continue
        name, no = names(who[0]), tidy(get('no')[0])
        if name.lower() in ('champion', 'champions') or not name:
            continue
        gone = re.match(r'(?:title )?(vacated|deactivated|vacant|unified|retired|abandoned|inactive|stripped|held up)\b', name, re.I)
        days = re.match(r'[<+]?\s*([\d,]+)', tidy(get('days')[0]).replace('≈', ''))
        event = tidy(get('event')[0])
        row = {'no': int(no) if no.isdigit() else None, 'champion': 'Vacant' if gone else name, 'date': when}
        if gone and out and out[-1]['champion'] == 'Vacant':
            continue  # vacated, then retired: one gap, not two
        if not gone:
            n = re.match(r'\d+', tidy(get('reign')[0]))
            row |= {'reign': int(n[0]) if n else None, 'event': None if event in ('', '—', 'N/A', 'House show', 'Live event') else event,
                    'place': tidy(get('place')[0]).strip('—') or None, 'days': int(days[1].replace(',', '')) if days else None}
        out.append(row)
    return out


def page(title):
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / (re.sub(r'\W+', '_', title) + '.json')
    if f.exists() and '--fresh' not in sys.argv:
        return json.loads(f.read_text())
    u = 'https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'parse', 'page': title, 'prop': 'text|revid', 'redirects': 1, 'format': 'json', 'formatversion': 2})
    for _ in range(3):
        try:
            d = json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30))
            break
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(min(60, int(e.headers.get('Retry-After') or 10)))
    else:
        raise SystemExit('Wikipedia asked us to slow down; try again later')
    f.write_text(json.dumps(d))
    time.sleep(.6)
    return d


def section(text, name):
    """The part of a page under one main heading, for pages that list several titles."""
    if not name:
        return text
    parts = re.split(r'(?=<h2\b)', text)
    return next(x for x in parts if x.startswith('<h2') and name in re.sub(r'<[^>]+>', '', html.unescape(x.split('</h2>')[0])))


def save(done):
    OUT.write_text(json.dumps(dict(sorted(done.items())), ensure_ascii=False, separators=(',', ':')).replace('{"no"', '\n{"no"') + '\n')


def holders():
    """(promotion, title) -> names of today's champions, from our own checked list."""
    out = {}
    for t in json.loads((ROOT / 'src/data/champions.json').read_text())['titles']:
        who = [re.search(r'^name: "?(.*?)"?$', (ROOT / f'src/content/wrestlers/{h}.md').read_text(), re.M)[1] for h in t['holders']]
        out[t['promotion'], t['title']] = who + t.get('also', []) + ([t['team']] if t.get('team') else [])
    return out


def same(a, b):
    """Do two champion names share a word of four letters or more (or match whole)?"""
    plain = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if c.isalnum() or c == ' ')
    a, b = plain(a), plain(b)
    return a == b or bool({w for w in a.split() if len(w) > 3} & {w for w in b.split() if len(w) > 3}) or (len(b) > 2 and b in a.split())


def held_back(rows, now, since=RECENT):
    """Drop recent changes our champions list does not confirm yet: they may be taped and not aired."""
    while rows and rows[-1]['date'] >= since and not any(same(rows[-1]['champion'], n) for n in now):
        rows = rows[:-1]
    if rows and rows[-1]['champion'] != 'Vacant':
        rows[-1]['days'] = None  # still counting
    return rows


def main():
    now = holders()
    picks = json.loads(PICKS.read_text())
    ids = [a for a in sys.argv[1:] if a != '--fresh']
    done = json.loads(OUT.read_text()) if OUT.exists() else {}
    for p in picks:
        if (ids and p['id'] not in ids) or (not ids and p['id'] in done):
            continue
        d = page(p['page'])
        if 'parse' not in d:
            print('✖', p['id'], d.get('error', {}).get('code'), flush=True)
            continue
        t = Tables()
        t.feed(section(d['parse']['text'], p.get('section')))
        found = max((reigns(r) for r in t.tables), key=len, default=[])
        if len(found) < 1:
            print('✖', p['id'], 'no table of reigns on', d['parse']['title'], flush=True)
            continue
        for r in found:
            r['date'] = FIX.get((p['id'], r['no']), r['date'])
        found += [r for r in EXTRA.get(p['id'], []) if r['date'] > found[-1]['date']]
        if p.get('retired'):
            # Stop at the vacancy that closed the title: later claims are not reigns.
            last = max((i for i, r in enumerate(found) if r['no']), default=len(found))
            end = next((i for i in range(last, len(found)) if found[i]['champion'] == 'Vacant'), len(found) - 1)
            found = found[:end + 1]
        found = checked(p['id'], found)
        if p.get('current'):
            champs = now[p['promotion'], p['current']]
            kept = held_back(found, champs, TAPES.get(p['promotion'], RECENT))
            if len(kept) < len(found):
                print('⏸', p['id'], len(found) - len(kept), 'recent change(s) not confirmed by champions.json, left out')
            found = kept
            if not any(same(found[-1]['champion'], n) for n in champs):
                print('⚠', p['id'], 'ends with', found[-1]['champion'], 'but champions.json says', champs)
        elif found[-1]['date'] >= RECENT and found[-1]['champion'] != 'Vacant':
            print('⚠', p['id'], 'changed recently and is not in champions.json: check that it has aired')
        done[p['id']] = {'page': d['parse']['title'], 'revision': d['parse']['revid'], 'reigns': found}
        save(done)
        print('✔', p['id'], len(found), '|', found[0]['champion'], found[0]['date'], '→', found[-1]['champion'], found[-1]['date'], flush=True)


if __name__ == '__main__':
    main()
