/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestParts } from "./test-parts.ts";

// The arguments of an end-to-end run, and which of its calls of Playwright gets which of them.
export class TestRunArguments {
  private static readonly PASSED_ON: RegExp = /^(?:--(?:list|ui|debug|test-list|help)(?:=|$)|-h$)/;
  private static readonly RUNS_NOTHING: RegExp = /^(?:--(?:list|help)|-h)$/;
  // What would put the end-to-end run's own arguments, or the failures of its two groups, where neither is found again.
  private static readonly REFUSED: RegExp = /^(?:--|--(?:output|last-failed-file)(?:=.*)?)$/s;
  private static readonly LAST_FAILED: string = "--last-failed";
  private static readonly REPEAT_EACH: string = "--repeat-each";
  private static readonly REPORTERS: readonly string[] = ["--reporter", "--add-reporter"];
  private static readonly ONE_WORKER: readonly string[] = ["--workers", "1"];
  private static readonly TWO_WORKERS: readonly string[] = ["--workers", "2"];

  private readonly rest: readonly string[];

  public readonly parts: TestParts | null;
  // Whether the run takes only the tests that failed in the last one, whose two groups each kept their own failures.
  public readonly isLastFailed: boolean;

  public constructor(args: readonly string[]) {
    const refused = args.find(t => TestRunArguments.REFUSED.test(t));
    if (refused !== undefined)
      throw new Error(`The end-to-end run takes no ${refused.split("=", 1).join()}: it adds arguments of its own at the end, and keeps the results of its two groups in folders of its own.`);
    this.parts = TestParts.fromArguments(args);
    this.isLastFailed = args.includes(TestRunArguments.LAST_FAILED);
    this.rest = TestParts.withoutShard(args).filter(t => t !== TestRunArguments.LAST_FAILED);
    if (this.isLastFailed && (this.parts !== null || this.isPassedOn))
      throw new Error(`${TestRunArguments.LAST_FAILED} goes with none of --shard, --list, --ui, --debug and --test-list.`);
  }

  // Whether the arguments ask Playwright for something else than a plain run, so they go to one call of it.
  public get isPassedOn(): boolean {
    return this.parts === null && this.rest.some(t => TestRunArguments.PASSED_ON.test(t));
  }

  public get runsNothing(): boolean {
    return this.isPassedOn && this.rest.some(t => TestRunArguments.RUNS_NOTHING.test(t));
  }

  // A listing is JSON with each test once, so it takes no other reporter and repeats nothing.
  public get forListing(): readonly string[] {
    return [TestRunArguments.REPEAT_EACH, ...TestRunArguments.REPORTERS].reduce(TestRunArguments.without, this.rest);
  }

  public get forTogether(): readonly string[] {
    return [...TestRunArguments.TWO_WORKERS, ...this.rest];
  }

  // Playwright takes the last number of workers it reads, so no other one counts, by --workers or -j.
  public get forAlone(): readonly string[] {
    return [...this.rest, ...TestRunArguments.ONE_WORKER];
  }

  // The arguments without the option, given as `--option=value` or as `--option value`.
  private static without(args: readonly string[], option: string): readonly string[] {
    return args.filter((t, index) => t !== option && !t.startsWith(`${option}=`) && args[index - 1] !== option);
  }
}
