"""Offline regression checks for text-only responses. No credentials required."""
import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from generator import Proposal, generate, validate_result


def sample():
    return {
        "details": dict(first="Rahul", second="Priya", city="Puri", venue="Rose Hall",
                        date="20 May 2027", time="6 PM"),
        "review": "",
        "choices": [
            dict(templateId=template, palette="Original", typeface="Classic",
                 headline="Wedding", wording="Celebrate with us")
            for template in ("reception", "sangeet", "anniversary")
        ],
    }


def request(prompt, language="English"):
    return dict(prompt=prompt, language=language, templates=[
        {"id": c["templateId"]} for c in sample()["choices"]
    ])


class GenerationTests(unittest.TestCase):
    def test_thirty_briefs(self):
        # Six event types with five different levels of detail, including absent facts.
        levels = [
            ("a family gathering", set()),
            ("Rahul invites you", {"first"}),
            ("Rahul & Priya, Puri", {"first", "second", "city"}),
            ("Rose Hall at 6 PM on 20 May 2027", {"venue", "time", "date"}),
            ("Rahul and Priya at Rose Hall, Puri, 20 May 2027, 6 PM",
             {"first", "second", "venue", "city", "date", "time"}),
        ]
        for event in ("Wedding", "Reception", "Engagement", "Anniversary", "Haldi", "Sangeet"):
            for text, expected in levels:
                with self.subTest(event=event, text=text):
                    result = validate_result(Proposal(**sample()), request(f"{event} — {text}."))
                    self.assertEqual({k for k, v in result.details.model_dump().items() if v}, expected)

    def test_partial_matches_are_not_names_or_times(self):
        result = validate_result(Proposal(**sample()), request("Rahulendra at 16 PM"))
        self.assertFalse(result.details.first)
        self.assertFalse(result.details.time)

    def test_rejects_duplicate_unknown_or_image_fields(self):
        bad = sample()
        bad["choices"][1]["templateId"] = "reception"
        with self.assertRaises(ValueError):
            Proposal(**bad)
        bad["choices"][1]["templateId"] = "unlisted"
        with self.assertRaises(ValueError):
            validate_result(Proposal(**bad), request("Please choose unlisted"))
        bad["choices"][1]["background"] = "https://example.com/art"
        with self.assertRaises(ValueError):
            Proposal(**bad)

    def test_copy_and_language(self):
        for text in ("{{name}}", "https://example.com", "hello\nworld"):
            bad = sample()
            bad["choices"][0]["headline"] = text
            with self.assertRaises(ValueError):
                validate_result(Proposal(**bad), request("A wedding"))
        brief = request("ରାହୁଲ ଓ ପ୍ରିୟା", "Odia")
        proposal = Proposal(**sample())
        with self.assertRaises(ValueError):
            validate_result(proposal, brief)
        for choice in proposal.choices:
            choice.headline = "ଶୁଭ ବିବାହ"
            choice.wording = "ଆପଣଙ୍କୁ ସାଦର ନିମନ୍ତ୍ରଣ"
        proposal.details.first = "ରାହୁଲ"
        self.assertEqual(validate_result(proposal, brief).details.first, "ରାହୁଲ")

    def test_refusal_and_truncation(self):
        client = Mock()
        for status in ("completed", "incomplete"):
            client.responses.parse.return_value = SimpleNamespace(status=status, output_parsed=None)
            with self.assertRaises(ValueError):
                generate(client, "test", request("A wedding"))
