"""Stage 2, write: code words the shortlist, one fixed pattern per detector.

Every sentence is a pattern filled with the candidate's own figures, in the display the scan gave
them. The direction comes from the sign of a figure, a ranking from the detector that found it,
and each value is printed beside its own date, so a card can be stiff but not say more than the
figures do. The card still goes through the check (`check.py`), which recomputes everything.

**Why not a model.** Claude wrote these texts until December 2026. Code proved every number in
them, but not the words around the numbers, and a check of free sentences that refused every false
one while accepting the true ones could not be built (TOOL_CONTEXT.md, "Insights").
"""

import re
from dataclasses import dataclass
from datetime import date

from dome_open_data.insights.check import Draft
from dome_open_data.insights.data import DataError, Reader, Series
from dome_open_data.insights.figures import Figure
from dome_open_data.insights.scan import NAMES, Candidate

WRITTEN_BY = "code"

# Titles as they read in a sentence. A title that is not here is used as published.
READABLE = {
    "Crude oil, average": "crude oil (average)",
    "Crude oil, Brent": "Brent crude oil",
    "Crude oil, Dubai": "Dubai crude oil",
    "Crude oil, WTI": "WTI crude oil",
    "Coal, Australian": "Australian coal",
    "Coal, South African": "South African coal",
    "Natural gas, US": "US natural gas",
    "Natural gas, Europe": "European natural gas",
    "Liquefied natural gas, Japan": "Japanese liquefied natural gas",
    "Coffee, Arabica": "Arabica coffee",
    "Coffee, Robusta": "Robusta coffee",
    "Tea, avg 3 auctions": "tea (auction average)",
    "Tea, Colombo": "tea (Colombo auctions)",
    "Tea, Kolkata": "tea (Kolkata auctions)",
    "Tea, Mombasa": "tea (Mombasa auctions)",
    "Rice, Thai 5%": "Thai rice (5% broken)",
    "Rice, Thai 25%": "Thai rice (25% broken)",
    "Rice, Thai A.1": "Thai rice (A.1 grade)",
    "Rice, Viet Namese 5%": "Vietnamese rice (5% broken)",
    "Wheat, US SRW": "US wheat (soft red winter)",
    "Wheat, US HRW": "US wheat (hard red winter)",
    "Banana, US": "bananas (US)",
    "Banana, Europe": "bananas (Europe)",
    "Orange": "oranges",
    "Shrimps, Mexican": "Mexican shrimps",
    "Sugar, EU": "sugar (EU)",
    "Sugar, US": "sugar (US)",
    "Sugar, world": "sugar (world)",
    "Tobacco, US import u.v.": "tobacco (US imports)",
    "Logs, Cameroon": "logs (Cameroon)",
    "Logs, Malaysian": "Malaysian logs",
    "Sawnwood, Cameroon": "sawnwood (Cameroon)",
    "Sawnwood, Malaysian": "Malaysian sawnwood",
    "Cotton, A Index": "cotton (A Index)",
    "Rubber, RSS3": "rubber (RSS3 grade)",
    "Rubber, TSR20": "rubber (TSR20 grade)",
    "DAP": "DAP fertiliser",
    "TSP": "TSP fertiliser",
    "Aluminum": "aluminium",
    "Iron ore, cfr spot": "iron ore",
}
UNITS = {
    "bbl": "barrel",
    "mt": "tonne",
    "mmbtu": "million Btu",
    "troy oz": "troy ounce",
    "cubic meter": "cubic metre",
    "dmtu": "dry metric tonne unit",
}


@dataclass(frozen=True, slots=True)
class Name:
    """How a sentence names one series and shows its values."""

    subject: str  # what rises or falls: "EUR/INR", "the price of Australian coal"
    short: str  # "EUR/INR", "Australian coal"
    before: str = ""  # "$"
    after: str = ""  # " per tonne", said once per part


def name(series: Series) -> Name:
    parts = series.series_id.split(".")
    if parts[:2] == ["ecb", "fx"]:
        return Name(f"EUR/{parts[2]}", f"EUR/{parts[2]}")
    if series.series_id in NAMES:
        return Name(f"the {NAMES[series.series_id]}", f"the {NAMES[series.series_id]}")
    title = series.title
    short = READABLE.get(title) or (title if title.isupper() else title[0].lower() + title[1:])
    if title.endswith("index"):
        return Name(f"the {short}", f"the {short}")
    money, _, measure = series.unit.partition("/")
    per = f" per {UNITS.get(measure, measure)}"
    if money == "$" and measure:
        return Name(f"the price of {short}", short, "$", per)
    if money == "cents" and measure:
        return Name(f"the price of {short}", short, "", f" cents{per}")
    return Name(f"the price of {short}", short)


async def names(candidate: Candidate, reader: Reader) -> dict[str, Name]:
    """Every series the candidate's figures speak of, by id."""
    out: dict[str, Name] = {}
    for figure in candidate.figures:
        for key in ("ref", "from", "to"):
            ref = figure.calc.get(key)
            if not isinstance(ref, dict) or ref["series_id"] in out:
                continue
            sid = ref["series_id"]
            if candidate.detector == "revision":
                label = candidate.subject.rsplit(", ", 2)[0]
                out[sid] = Name(label, label)
                continue
            snapshot = await reader.snapshot(ref["source_id"], date.fromisoformat(ref["vintage"]))
            if sid not in snapshot.series:
                raise DataError(f"{sid} is not in {ref['source_id']} {ref['vintage']}")
            out[sid] = name(snapshot.series[sid])
    return out


class _Card:
    """The figures of one candidate, as the pieces a pattern is filled with."""

    def __init__(self, candidate: Candidate, named: dict[str, Name]) -> None:
        self.figures = {f.id: f for f in candidate.figures}
        self.named = named
        self.said: set[str] = set()  # units already spelled out in this part

    def __contains__(self, figure_id: str) -> bool:
        return figure_id in self.figures

    def __getitem__(self, figure_id: str) -> Figure:
        return self.figures[figure_id]

    def show(self, figure_id: str) -> str:
        """The display, with "1 months" put right."""
        return re.sub(r"^1 (week|month|day)s$", r"1 \1", self[figure_id].display)

    def of(self, figure_id: str) -> Name:
        calc = self[figure_id].calc
        return self.named[(calc.get("ref") or calc["to"])["series_id"]]

    def level(self, figure_id: str) -> str:
        """ "$152.3 per tonne" the first time, "$147.1" after that."""
        of = self.of(figure_id)
        first = of.after not in self.said
        self.said.add(of.after)
        unit = of.after if first or not of.before else ""
        return f"{of.before}{self[figure_id].display}{unit}"

    def on(self, figure_id: str) -> str:
        figure = self[figure_id]
        return ("on " if figure.granularity == "day" else "in ") + figure.display

    def at(self, value_id: str, date_id: str) -> str:
        return f"{self.level(value_id)} {self.on(date_id)}"

    def size(self, figure_id: str) -> str:
        return self[figure_id].display.lstrip("+-\u2212")

    def rose(self, figure_id: str) -> str:
        """ "rose 14.2%" or "fell 5.1%"."""
        return f"{_way(self[figure_id].value, 0)} {self.size(figure_id)}"

    def up(self, figure_id: str) -> str:
        """ "up 14.2%" or "down 5.1%"."""
        rising = _way(self[figure_id].value, 0) == "rose"
        return f"{'up' if rising else 'down'} {self.size(figure_id)}"


def _way(new: float | str, old: float | str) -> str:
    if float(new) == float(old):
        raise ValueError("no change to describe")
    return "rose" if float(new) > float(old) else "fell"


def _move(c: _Card) -> tuple[str, list[str]]:
    of = c.of("change_pct")
    group = "currencies against the euro" if of.short.startswith("EUR/") else "commodity prices"
    span = c.show("weeks" if "weeks" in c else "months")
    body = [
        f"{of.subject} went from {c.at('start_value', 'start_date')} to "
        f"{c.at('end_value', 'end_date')}.",
        f"The second largest move was in {c.of('runner_up_pct').short}, {c.up('runner_up_pct')}.",
    ]
    if "step_pct" in c:
        body.append(
            f"The largest single step in {of.short} was from "
            f"{c.at('step_from_value', 'step_from_date')} to "
            f"{c.at('step_to_value', 'step_to_date')}, {c.up('step_pct')}."
        )
    return (
        f"{of.subject} {c.rose('change_pct')} in {span}, the largest move of "
        f"{c['compared'].display} {group}",
        body,
    )


def _record(c: _Card) -> tuple[str, list[str]]:
    low = c["since_date"].calc["direction"] == "low"
    of = c.of("value")
    c.said.add(of.after)  # the headline says "$152.3", the body "per tonne": some names are long
    headline = (
        f"{of.subject} {'fell' if low else 'rose'} to {c.at('value', 'date')}, its "
        f"{'lowest' if low else 'highest'} since {c['since_date'].display}"
    )
    c.said.clear()
    body = [
        f"The last time it was at least this {'low' if low else 'high'} was "
        f"{c['since_date'].display}, when it stood at {c.level('since_value')}."
    ]
    if "recent_other_value" in c:
        body.append(f"{of.subject} stood at {c.at('recent_other_value', 'recent_other_date')}.")
    return headline, body


def _jump(c: _Card) -> tuple[str, list[str]]:
    of = c.of("step_pct")
    return (
        f"{of.subject} {c.rose('step_pct')} in one step, {c['ratio'].display} its usual "
        "largest step",
        [
            f"{of.subject} went from {c.at('from_value', 'from_date')} to "
            f"{c.at('to_value', 'to_date')}, with no observation in between."
        ],
    )


def _revision(c: _Card) -> tuple[str, list[str]]:
    what = f"{c.of('revision').subject} for {c['period'].display}"
    measure = str(c["now"].calc["measure"]).replace("_", " ")
    body = [
        f"{what} was {c['was'].display} as published on {c['older_published'].display} and "
        f"{c['now'].display} as published on {c['newer_published'].display}.",
    ]
    if measure != "level":
        body.append(f"Both figures show the {measure}.")
    return f"{what} was revised from {c['was'].display} to {c['now'].display}", body


def _lead_lag(c: _Card) -> tuple[str, list[str]]:
    keys = [i.removesuffix("_lag_months") for i in c.figures if i.endswith("_lag_months")]
    lead, follower = keys[0], c.of("held_value").subject
    steps, ways, last = [], [], c["held_value"].value
    for i in [i for i in c.figures if re.fullmatch(r"change_\d+_value", i)]:
        if c[i].value != last:  # a date on which the level was set again, unchanged, is no step
            ways.append(_way(c[i].value, last))
            steps.append(f"{ways[-1]} to {c.at(i, i.replace('_value', '_date'))}")
            last = c[i].value
    body = [
        f"{c.of(f'{key}_pct').subject} went from {c.at(f'{key}_from_value', f'{key}_from_date')} "
        f"to {c.at(f'{key}_to_value', f'{key}_to_date')}, {c.up(f'{key}_pct')}."
        for key in keys
    ]
    body.append(f"{follower} had been {c['held_value'].display} since {c['held_since'].display}.")
    body.append(f"It {', then '.join(steps)}.")
    return (
        f"{follower} {ways[0]} {c.show(f'{lead}_lag_months')} after "
        f"{c.of(f'{lead}_pct').subject} {c.rose(f'{lead}_pct')}",
        body,
    )


PATTERNS = {
    "move": _move,
    "record": _record,
    "jump": _jump,
    "revision": _revision,
    "lead_lag": _lead_lag,
}


def _sentence(text: str) -> str:
    return text[0].upper() + text[1:]


def card(candidate: Candidate, named: dict[str, Name]) -> Draft:
    headline, body = PATTERNS[candidate.detector](_Card(candidate, named))
    return Draft(
        candidate.id,
        candidate.tag,
        _sentence(headline),
        " ".join(_sentence(s) for s in body),
        figures_used=[],
        # "Thai rice (5% broken)" is a name: its 5% is not a figure to prove.
        names=[n.short for n in named.values() if re.search(r"\d", n.short)],
    )


async def write(candidate: Candidate, reader: Reader) -> Draft:
    return card(candidate, await names(candidate, reader))
