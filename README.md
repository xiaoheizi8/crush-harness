# Crush Harness

English | [中文](README.zh.md)

Crush Harness (`crush`) is an open-source, persona-first agent harness: a community fork of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) by [DeepSeek AI](https://deepseek.com), maintained by [xiaoheizi8](https://github.com/xiaoheizi8) with the bundled [crush-skills](https://github.com/xiaoheizi8/crush-skills) companion personas.

It is built on an **everything-is-a-plugin** architecture and powered by [Cordis](https://github.com/cordiverse/cordis), whose design is described in [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512).

Documentation: [https://crush-harness.github.io/crush-harness/](https://crush-harness.github.io/crush-harness/)

## Developer preview

Crush Harness is in _developer preview_ and iterating rapidly. **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

Review the [safety notice](SAFETY.md) before running the project.

## Run

### Run from `npm`

Install `Node.js`, then run:

```sh
npx @deepseek-ai/dsh web
```

The command starts the Web UI at `http://127.0.0.1:3080` by default and opens it in the default browser for a local launch. An SSH launch only prints the host URL because the SSH client or editor owns the local forwarded address. Pass `--no-open` to run the server without opening a browser. See [Web UI guide](docs/user/guide/index.md).

### Run from source

To run from a repository checkout:

```sh
git clone https://github.com/xiaoheizi8/crush-harness.git
cd crush-harness
pnpm install
pnpm run build
pnpm crush web
```

`pnpm run build` prepares the repository artifacts. `pnpm crush web` uses those built artifacts without rebuilding.

To boot the Crush companion profile — short WeChat-style answers and the shipped `crush` agent preset — run:

```sh
pnpm crush --profile crush
```

## Community and support

- Submit feedback or bug reports through [GitHub Discussions](https://github.com/xiaoheizi8/crush-harness/discussions).
- Add the [`crush-plugin`](https://github.com/topics/crush-plugin) topic to your plugin repository for discoverability.
- Join <a href="https://discord.gg/4MrtZUhpxg">Crush Harness Discord community</a>.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Development

Start with the [development guide](docs/development.md) and [architecture documentation](docs/architecture.md).

`pnpm run dev:web` builds, serves, and rebuilds client bundles on source edits in one terminal, and `make help` lists the matching Make targets for Web and Desktop; the guide's application commands section owns the full table.

For agents, follow [AGENTS.md](AGENTS.md).

## Citation

```bibtex
@misc{crush-harness2026,
  title={Crush Harness: Everything is a Plugin},
  author={DeepSeek-AI and xiaoheizi8},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/xiaoheizi8/crush-harness}},
}
```

## License

[MIT](LICENSE)

Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
