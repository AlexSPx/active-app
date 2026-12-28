export interface CoachArtifactManifest {
  url: string
  byteSize: number
  sha256: string
}

export interface CoachModelManifest extends CoachArtifactManifest {
  id: string
  revision: string
  quantization: string
  runtime: string
  tokenizerAndChatTemplate: string
  license: string
  settings: { contextTokens: number; temperature: number }
}

// Sizes and SHA-256 digests identify the exact downloadable artifacts.
export const coachModels: readonly CoachModelManifest[] = [
  {
    id: 'gemma-4-e2b-it-qat-q4-0',
    revision: '675cff42a74c774d6cb76f76d8eacb49b48c9b93',
    url: 'https://huggingface.co/google/gemma-4-E2B-it-qat-q4_0-gguf/resolve/675cff42a74c774d6cb76f76d8eacb49b48c9b93/gemma-4-E2B_q4_0-it.gguf',
    byteSize: 3349516256,
    sha256: 'fa401b55b07ee70a54c6dae3903c783a6e65064312529ea57175cb5f8dec6634',
    quantization: 'Q4_0 QAT',
    runtime: 'llama.rn 0.13.0-rc.9; device compatibility unverified',
    tokenizerAndChatTemplate: 'GGUF embedded Gemma 4 tokenizer and chat template',
    license: 'Gemma terms: https://ai.google.dev/gemma/docs/gemma_4_license',
    settings: { contextTokens: 4096, temperature: 0.2 },
  },
  {
    id: 'qwen3-5-2b-workouts-q8-0',
    revision: 'full-20261105T212035Z',
    url: 'https://gbpgvjxjnr.ufs.sh/f/CYkAIDPhkDBqSBF4JCeUd6Y8bJR9jLz5t2afWrgI4mQwMOkK',
    byteSize: 2076674848,
    sha256: '7b3bd3549302569acdb7fde1c87e60dd620dce63d55132125b84bb7e5bfa12da',
    quantization: 'Q8_0',
    runtime: 'llama.rn 0.13.0-rc.9; device compatibility unverified',
    tokenizerAndChatTemplate: 'GGUF embedded Qwen3.5 tokenizer and chat template',
    license: 'Apache-2.0: https://huggingface.co/Qwen/Qwen3.5-2B/blob/main/LICENSE',
    settings: { contextTokens: 4096, temperature: 0.2 },
  },
  {
    id: 'qwen3-5-2b-workouts-q4-k-m',
    revision: 'full-20261105T212035Z',
    url: 'https://gbpgvjxjnr.ufs.sh/f/CYkAIDPhkDBqoaoB81EBUmdN8ix7cZCutpDLTHbrVjY2wAXk',
    byteSize: 1312164640,
    sha256: '318236cfed89c728a456901350b161a91e92261988bbb2ba31e82f3b7a8b38d1',
    quantization: 'Q4_K_M',
    runtime: 'llama.rn 0.13.0-rc.9; device compatibility unverified',
    tokenizerAndChatTemplate: 'GGUF embedded Qwen3.5 tokenizer and chat template',
    license: 'Apache-2.0: https://huggingface.co/Qwen/Qwen3.5-2B/blob/main/LICENSE',
    settings: { contextTokens: 4096, temperature: 0.2 },
  },
]

export const activeCoachModel = coachModels[2]

export const progressionExtractionModel = {
  id: 'qwen2-5-0-5b-progression-extraction',
  baseRevision: '7ae557604adf67be50417f59c2c2f167def9a775',
  license: 'Apache-2.0: https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/7ae557604adf67be50417f59c2c2f167def9a775/LICENSE',
  settings: { contextTokens: 4096, temperature: 0.2 },
  base: {
    byteSize: 397807424,
    sha256: '0cb482f79af9f2c7326af0f312d19c15b8d52865a6a311378824d96ea40d59b6',
  },
  adapter: {
    byteSize: 17619936,
    sha256: '2b1d3fe0fab8f322135f97c9c26c98949c4e7e43ca527167398add40a3f62e6a',
  },
}

const progressionDownloadUrls = {
  base: 'https://gbpgvjxjnr.ufs.sh/f/CYkAIDPhkDBqkIykuelrXJ6vO3xUoAY50tMZmj4eBcLRhlTn',
  adapter: 'https://gbpgvjxjnr.ufs.sh/f/CYkAIDPhkDBq7spqXj8pvR4QfnzV5WXokae3A16rHOLqb0jw',
}

const generalDevAdapter: CoachArtifactManifest = {
  url: 'https://gbpgvjxjnr.ufs.sh/f/CYkAIDPhkDBqVLt6vkhrQuKozHDfSR4m7p93snN1kxFUPVv5',
  byteSize: 17619936,
  sha256: 'd97c4da4bf9214893562bb7a44fafcb6ad8714c82475a4c4f3f81cae02ae0287',
}

function isGeneralDevAdapter(file: CoachArtifactManifest): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__ &&
    file.url === generalDevAdapter.url &&
    file.byteSize === generalDevAdapter.byteSize &&
    file.sha256 === generalDevAdapter.sha256
}

export function getGeneralDevModelFiles(adapterUrl?: string) {
  const adapter = { ...generalDevAdapter, url: adapterUrl ?? '' }
  if (isGeneralDevAdapter(adapter)) {
    return {
      base: { ...progressionExtractionModel.base, url: progressionDownloadUrls.base },
      adapter,
    }
  }
}

export const progressionOnly =
  typeof __DEV__ !== 'undefined' && __DEV__ && process.env.EXPO_PUBLIC_COACH_PROGRESSION_ONLY === '1'

export function isCoachArtifactUrlAllowed(model: CoachArtifactManifest): boolean {
  return model.url.startsWith('https://') || (progressionOnly && isPinnedProgressionArtifact(model))
}

function isPinnedProgressionArtifact(model: CoachArtifactManifest): boolean {
  return (['base', 'adapter'] as const).some((kind) => {
    const pinned = progressionExtractionModel[kind]
    const name = kind === 'base'
      ? 'qwen2.5-0.5b-instruct-q4_k_m.gguf'
      : 'qwen2.5-0.5b-progression-extraction-lora.gguf'
    return model.byteSize === pinned.byteSize && model.sha256 === pinned.sha256 &&
      (model.url === progressionDownloadUrls[kind] ||
        ['192.168.0.15', '127.0.0.1', '100.65.94.91'].some(
          (host) => model.url === `http://${host}:8100/${name}`
        ))
  })
}

export function getProgressionModelFiles(baseUrl?: string, adapterUrl?: string) {
  if (!baseUrl || !adapterUrl) return undefined
  const base = { ...progressionExtractionModel.base, url: baseUrl }
  const adapter = { ...progressionExtractionModel.adapter, url: adapterUrl }
  const allowed = progressionOnly ? isPinnedProgressionArtifact : isCoachArtifactUrlAllowed
  if (allowed(base) && allowed(adapter)) return { base, adapter }
}
