/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { TestRunArguments } from "../fixtures/test-run-arguments.ts";

describe("TestRunArguments", () => {
  it("runs the first group with two workers unless the caller names a number, and the tests that run alone with one whatever they name", () => {
    for (const workers of [["--workers=3"], ["--workers", "3"], ["-j", "3"], ["-j3"]]) {
      const run = new TestRunArguments([...workers, "focus.spec.ts"]);

      expect([run.isPassedOn, run.forTogether, run.forAlone]).toEqual([false, ["--workers", "2", ...workers, "focus.spec.ts"], [...workers, "focus.spec.ts", "--workers", "1"]]);
    }
  });

  it("splits a run that repeats its tests or names projects like any other, and lists each test once", () => {
    for (const repeat of [["--repeat-each=2"], ["--repeat-each", "2"]]) {
      const run = new TestRunArguments([...repeat, "--project=browser app", "--project=browser app in front", "keys.spec.ts"]);

      expect([run.isPassedOn, run.forListing]).toEqual([false, ["--project=browser app", "--project=browser app in front", "keys.spec.ts"]]);
      expect([run.forTogether, run.forAlone].every(t => repeat.every(part => t.includes(part)))).toBe(true);
    }
  });

  it("gives the caller's reporter to the runs and never to a listing", () => {
    for (const reporter of [["--reporter=list"], ["--reporter", "list"], ["--add-reporter=list"], ["--add-reporter", "list"], ["--reporter=dot", "--add-reporter=list"]]) {
      const run = new TestRunArguments([...reporter, "focus.spec.ts"]);

      expect([run.forListing, run.forTogether, run.forAlone]).toEqual([["focus.spec.ts"], ["--workers", "2", ...reporter, "focus.spec.ts"], [...reporter, "focus.spec.ts", "--workers", "1"]]);
    }
  });

  it("passes on what isn't a plain run, with one worker at its end, and says which of it runs no test", () => {
    for (const option of ["--ui", "--debug", "--test-list=tests.txt"]) {
      const run = new TestRunArguments([option, "--workers=4"]);

      expect([run.isPassedOn, run.runsNothing, run.forAlone]).toEqual([true, false, [option, "--workers=4", "--workers", "1"]]);
    }
    for (const option of ["--list", "--help", "-h"])
      expect([new TestRunArguments([option]).isPassedOn, new TestRunArguments([option]).runsNothing]).toEqual([true, true]);
  });

  it("refuses a separator, after which its own number of workers would count for nothing, and another place for the results, in every kind of run", () => {
    for (const [option, name] of [["--", "--"], ["--output=artifacts", "--output"], ["--output", "--output"], ["--last-failed-file=failures.json", "--last-failed-file"], ["--last-failed-file", "--last-failed-file"]] as const)
      for (const kind of [[], ["--debug"], ["--shard=1/4"], ["--last-failed"]])
        expect(() => new TestRunArguments([...kind, "--workers=2", "focus.spec.ts", option])).toThrow(`The end-to-end run takes no ${name}: `);
    expect(new TestRunArguments(["--output-size"]).forListing).toEqual(["--output-size"]);
  });

  it("reads the part, and keeps the other arguments", () => {
    const run = new TestRunArguments(["--shard=2/4", "--headed"]);

    expect([run.parts?.part, run.parts?.parts, run.isPassedOn, run.runsNothing, run.forListing]).toEqual([2, 4, false, false, ["--headed"]]);
  });

  it("takes --last-failed out of every call, since the runner reads the failures of both groups itself", () => {
    const run = new TestRunArguments(["--last-failed", "keys.spec.ts"]);

    expect([run.isLastFailed, run.forListing, run.forTogether, run.forAlone]).toEqual([true, ["keys.spec.ts"], ["--workers", "2", "keys.spec.ts"], ["keys.spec.ts", "--workers", "1"]]);
    expect(new TestRunArguments(["keys.spec.ts"]).isLastFailed).toBe(false);
  });

  it("refuses --last-failed with a part or with what is passed on", () => {
    for (const option of ["--shard=1/4", "--list", "--ui", "--debug", "--test-list=tests.txt"])
      expect(() => new TestRunArguments(["--last-failed", option])).toThrow("--last-failed goes with none of --shard, --list, --ui, --debug and --test-list.");
  });
});
