// @ts-nocheck
/* eslint-disable */
import { WorkflowEntrypoint } from "cloudflare:workers";

export class CI extends WorkflowEntrypoint {
	async run(event: any, step: any) {
		const { checkout } = event.payload;

		const installStart = Date.now();
		const install = await step.runner("install", {
			command: "cd repo && npm ci --no-audit --no-fund",
			inputs: [checkout],
			outputs: { modules: "repo/node_modules" },
			instanceSize: "standard-2",
			cache: "auto",
		});
		const installMs = Date.now() - installStart;

		const runStep = async (name: string, command: string) => {
			const t0 = Date.now();
			const res = await step.runner(name, {
				command,
				inputs: [checkout, install.outputs.modules],
				instanceSize: "standard-2",
				allowFailure: true,
			});
			return {
				name,
				passed: res.exitCode === 0,
				exitCode: res.exitCode,
				cached: res.cached === true,
				durationMs: Date.now() - t0,
				logs: res.logs?.data ?? "",
			};
		};

		const checks = await Promise.all([
			runStep("typecheck", "cd repo && npm run type-check"),
		]);

		const steps = [
			{
				name: "install",
				passed: install.exitCode === 0,
				exitCode: install.exitCode,
				cached: install.cached === true,
				durationMs: installMs,
				logs: install.logs?.data ?? "",
			},
			...checks,
		];

		const failed = steps.filter((s) => !s.passed);
		return {
			passed: failed.length === 0,
			steps,
			logs: failed.map((s) => `=== ${s.name} ===\n${s.logs}`).join("\n\n"),
		};
	}
}
