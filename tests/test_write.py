"""The sentences code writes: what they say, that they pass the check, and that they read well."""

import json
import re
from dataclasses import replace
from datetime import date
from typing import Any

import pytest

from dome_open_data.insights import check as checker
from dome_open_data.insights import scan, write
from dome_open_data.insights.config import InsightsConfig
from dome_open_data.insights.data import Reader
from dome_open_data.registry import Source
from dome_open_data.storage import Storage
from tests.test_insights import (  # noqa: F401  (the fixtures are used by name)
    BRL,
    ENERGY,
    EURUSD,
    candidates,
    config,
    registry,
    resumed,
    storage,
    with_gdp,
)
from tests.test_runner import sync

Found = dict[str, scan.Candidate]
VALUE = r"\$?([\d,.]+\d%?)(?: (?:cents )?per [a-zB ]+?)?"
DATE = (
    r"((?:\d+ )?(?:January|February|March|April|May|June|July|August|September|October|November"
    r"|December) \d{4})"
)


@pytest.fixture
def reader(storage: Storage, registry: dict[str, Source]) -> Reader:  # noqa: F811
    return Reader(storage, registry)


@pytest.fixture
def found(
    storage: Storage,  # noqa: F811
    registry: dict[str, Source],  # noqa: F811
    config: InsightsConfig,  # noqa: F811
) -> Found:
    return candidates(storage, registry, config)


def text(candidate: scan.Candidate, reader: Reader) -> tuple[str, str]:
    draft = sync(write.write(candidate, reader))
    return draft.headline, draft.body


def test_each_detector_s_card_word_for_word(found: Found, reader: Reader) -> None:
    assert text(found[BRL], reader) == (
        "EUR/BRL rose 14.2% in 5 weeks, the largest move of 29 currencies against the euro",
        "EUR/BRL went from 5.6339 on 20 October 2026 to 6.4349 on 24 November 2026. The second "
        "largest move was in EUR/ILS, up 5.1%. The largest single step in EUR/BRL was from 5.6485 "
        "on 23 October 2026 to 6.2523 on 26 October 2026, up 10.7%.",
    )
    assert text(found[EURUSD], reader) == (
        "EUR/USD fell to 1.0939 on 23 November 2026, its lowest since 2 April 2025",
        "The last time it was at least this low was 2 April 2025, when it stood at 1.0803. "
        "EUR/USD stood at 1.1267 on 4 November 2026.",
    )
    assert text(found[ENERGY], reader) == (
        "The ECB deposit facility rate rose 3 months after the price of Brent crude oil rose 45.9%",
        "The price of Brent crude oil went from $71.1 per barrel in February 2026 to $103.7 in "
        "March 2026, up 45.9%. The price of European natural gas went from $11.24 per million Btu "
        "in February 2026 to $17.91 in March 2026, up 59.3%. The ECB deposit facility rate had "
        "been 2.00% since 11 June 2025. It rose to 2.25% on 17 June 2026, then rose to 2.50% on "
        "16 September 2026.",
    )
    assert text(found["jump:worldbank.pinksheet.FISH_MEAL.WLD.M"], reader) == (
        "The price of fish meal rose 23.9% in one step, 4.0 times its usual largest step",
        "The price of fish meal went from $2,103 per tonne in July 2026 to $2,605 in August 2026, "
        "with no observation in between.",
    )


def test_a_revision_says_which_publication_said_what(
    with_gdp: Storage,  # noqa: F811
    resumed: dict[str, Source],  # noqa: F811
    config: InsightsConfig,  # noqa: F811
) -> None:
    (revision,) = sync(scan.revisions(Reader(with_gdp, resumed), config, date(2026, 11, 26)))
    draft = sync(write.write(revision, Reader(with_gdp, resumed)))
    period, was, now = (revision.figure(i) for i in ("period", "was", "now"))
    assert period and was and now
    assert draft.headline == (
        f"US real GDP for {period.display} was revised from {was.display} to {now.display}"
    )
    assert "as published on 31 July 2009 and" in draft.body
    assert draft.body.endswith("Both figures show the annualised growth.")
    result = sync(checker.check(revision, draft, Reader(with_gdp, resumed)))
    assert result.problems == [] and result.passed


def test_every_finding_s_card_passes_the_whole_check(found: Found, reader: Reader) -> None:
    assert {c.detector for c in found.values()} == {"move", "record", "jump", "lead_lag"}
    for candidate in found.values():
        draft = sync(write.write(candidate, reader))
        assert sync(checker.check(candidate, draft, reader)).problems == [], draft


def test_the_direction_follows_the_figures(found: Found, reader: Reader) -> None:
    """Every card again with its direction turned round in the figures: the words must turn too."""
    swaps = {"rose": "fell", "up": "down", "highest": "lowest", "high": "low"}
    both = swaps | {b: a for a, b in swaps.items()}

    def turned(part: str) -> list[str]:
        return [both[w] for w in re.findall(r"[a-z]+", part) if w in both]

    def words(part: str) -> list[str]:
        return [w for w in re.findall(r"[a-z]+", part) if w in both]

    seen = 0
    for candidate in found.values():
        mirrored = replace(candidate, figures=[_mirror(f) for f in candidate.figures])
        for before, after in zip(text(candidate, reader), text(mirrored, reader), strict=True):
            assert words(after) == turned(before), after
            seen += len(words(after))
    assert seen > 80


def _mirror(figure: Any) -> Any:
    """Falls become rises: percentages change sign, and levels are read upside down."""
    calc = json.loads(json.dumps(figure.calc))
    if "direction" in calc:
        calc["direction"] = {"low": "high", "high": "low"}[calc["direction"]]
    if figure.is_date or calc["op"] not in ("pct", "obs"):
        return replace(figure, calc=calc)
    return replace(figure, value=-float(figure.value), calc=calc)


def test_every_value_stands_beside_its_own_date(found: Found, reader: Reader) -> None:
    """Read back from the text: each "VALUE on DATE" must be one observation in the store."""
    pairs = 0
    for candidate in found.values():
        observed = {
            (f.display, f.calc["ref"]["period"]) for f in candidate.figures if f.calc["op"] == "obs"
        }
        dates = {f.display: str(f.value) for f in candidate.figures if f.is_date}
        for part in text(candidate, reader):
            beside = re.findall(rf"{VALUE} (?:on|in) {DATE}", part)
            since = re.findall(rf"was {DATE}, when it stood at {VALUE}", part)
            for value, when in beside + [(value, when) for when, value in since]:
                assert (value, dates[when]) in observed, part
                pairs += 1
    assert pairs > 90


def test_every_series_has_a_name_that_reads_well_and_passes(found: Found, reader: Reader) -> None:
    seen = set()
    for key in (EURUSD, "record:worldbank.pinksheet.COAL_AUSTRALIAN.WLD.M"):
        candidate = found[key]
        (old,) = candidate.series
        for sid, series in sync(reader.snapshot(candidate.source_ids[0])).series.items():
            figures = [
                replace(f, calc=json.loads(json.dumps(f.calc).replace(old, sid)))
                for f in candidate.figures
            ]
            twin = replace(candidate, figures=figures, series={sid})
            draft = sync(write.write(twin, reader))
            verdict = checker.Verdict(twin.id)
            checker.match(twin, draft, verdict)
            assert verdict.problems == [], draft
            short = write.name(series).short
            assert short not in seen, short  # two series never share a name
            assert "," not in short, short  # "Coal, Australian" is a catalogue entry, not a name
            seen.add(short)
    assert "Australian coal" in seen and "EUR/USD" in seen


def test_a_level_set_again_unchanged_is_not_a_step(found: Found, reader: Reader) -> None:
    candidate = found[ENERGY]
    figures = [
        replace(f, value=2.25, display="2.25%") if f.id == "change_2_value" else f
        for f in candidate.figures
    ]
    _, body = text(replace(candidate, figures=figures), reader)
    assert body.endswith("It rose to 2.25% on 17 June 2026.")


def test_a_year_is_not_read_out_of_a_larger_number() -> None:
    def kinds(part: str) -> list[tuple[str, str]]:
        return [(m.kind, m.text) for m in checker.mentions(part)]

    assert kinds("in 2026") == kinds("in 2026.") == [("year", "2026")]
    for number in ("+2000.0%", "$2034.00", "2000 per cent"):
        assert {kind for kind, _ in kinds(number)} == {"number"}
