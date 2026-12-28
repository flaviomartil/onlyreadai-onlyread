"""Exercise the site builder's text output and --check mode against a fixture tree."""
import contextlib
import io
import json
import pathlib
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent / "site"))
import build_site

POLICY = {
    "targetDomains": ["app.example.test", "api.example.test"],
    "blockedGetPaths": ["/unsave", "/archive"],
}


class BuildSiteTests(unittest.TestCase):
    def setUp(self):
        self.root = pathlib.Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.object(build_site, "ROOT", self.root))

    def add_app(self, app, *, site=None, coverage=None, policy=None):
        src = self.root / "apps" / app
        src.mkdir(parents=True)
        if site is not None:
            (src / "site.json").write_text(json.dumps(site))
        if coverage is not None:
            (src / "coverage.json").write_text(json.dumps(coverage))
        if policy is not None:
            (src / "policy.json").write_text(json.dumps(policy))
        return src

    def add_generated_outputs(self, app):
        src, site_meta, pol, cache, coverage = build_site.load_inputs(app)
        name = site_meta.get("name", app.title())
        profile = build_site.build_profile(app, name, site_meta, pol, cache, coverage)
        profile_path = self.root / "extension" / "policy" / "sites" / f"{app}.json"
        profile_path.parent.mkdir(parents=True, exist_ok=True)
        profile_path.write_text(json.dumps(profile, indent=1) + "\n")
        (src / "README.md").write_text(build_site.readme(app, name, profile, src, site_meta, coverage))
        registry_path = self.root / "extension" / "src" / "background" / "sites.generated.ts"
        registry_path.parent.mkdir(parents=True, exist_ok=True)
        registry_path.write_text(build_site.registry_text())
        docs_path = self.root / "docs" / "SITES.md"
        docs_path.parent.mkdir(parents=True, exist_ok=True)
        docs_path.write_text(build_site.sites_doc())

    def test_build_profile_keeps_domains_and_blocked_paths(self):
        self.add_app(
            "demo",
            site={"name": "Demo"},
            policy=POLICY,
            coverage={"passes": ["Read the list"], "refused": ["Delete an item"]},
        )
        _, site_meta, pol, cache, coverage = build_site.load_inputs("demo")
        profile = build_site.build_profile("demo", "Demo", site_meta, pol, cache, coverage)
        self.assertEqual(profile["domains"], ["app.example.test", "api.example.test"])
        self.assertEqual(profile["blockedGetPaths"], ["/unsave", "/archive"])

    def test_readme_lists_coverage_and_is_complete_without_how_it_works(self):
        coverage = {
            "passes": ["Read the list", "Search items"],
            "refused": ["Delete an item", "Save an item"],
        }
        src = self.add_app("demo", site={"name": "Demo", "description": "A demo site."}, policy=POLICY, coverage=coverage)
        _, site_meta, pol, cache, loaded_coverage = build_site.load_inputs("demo")
        profile = build_site.build_profile("demo", "Demo", site_meta, pol, cache, loaded_coverage)
        text = build_site.readme("demo", "Demo", profile, src, site_meta, loaded_coverage)
        lines = text.splitlines()
        self.assertEqual(lines[0], "# Demo")
        self.assertIn("Domains: `app.example.test`, `api.example.test`", lines)
        self.assertIn("## Tested", lines)
        for item in coverage["passes"] + coverage["refused"]:
            self.assertIn(f"- {item}", lines)
        self.assertIn("## How it was verified", lines)
        self.assertIn("python3 harness/site/build_site.py demo", text)
        self.assertTrue(text.endswith("\n"))
        self.assertFalse((src / "how-it-works.md").exists())

    def test_sites_doc_lists_every_site_in_stable_order(self):
        for app, name in [("gmail", "Gmail"), ("calendar", "Google Calendar"), ("zeta", "Zeta"), ("alpha", "Alpha")]:
            self.add_app(
                app,
                site={"name": name},
                policy=POLICY,
                coverage={"passes": [f"Read {app}"], "refused": [f"Write {app}"]},
            )
        self.add_app("site-only", site={"name": "Site Only"}, policy=POLICY)
        text = build_site.sites_doc()
        headings = [line for line in text.splitlines() if line.startswith("## ")]
        self.assertEqual(headings, ["## Gmail", "## Google Calendar", "## Alpha", "## Zeta"])
        for app in ["gmail", "calendar", "zeta", "alpha"]:
            self.assertIn(f"- Read {app}", text)
            self.assertIn(f"- Write {app}", text)
        self.assertNotIn("Site Only", text)

    def test_check_passes_when_outputs_match(self):
        self.add_app(
            "demo",
            site={"name": "Demo"},
            policy=POLICY,
            coverage={"passes": ["Read the list"], "refused": ["Delete an item"]},
        )
        self.add_generated_outputs("demo")
        before = {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(build_site.check(["demo"]), 0)
        self.assertIn("check passed", output.getvalue())
        after = {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}
        self.assertEqual(before, after)

    def test_check_reports_drifted_file(self):
        self.add_app(
            "demo",
            site={"name": "Demo"},
            policy=POLICY,
            coverage={"passes": ["Read the list"], "refused": ["Delete an item"]},
        )
        self.add_generated_outputs("demo")
        readme = self.root / "apps" / "demo" / "README.md"
        readme.write_text(readme.read_text() + "drifted\n")
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(build_site.check(["demo"]), 1)
        self.assertIn("out of date: apps/demo/README.md", output.getvalue())


if __name__ == "__main__":
    unittest.main()
