import { useEffect, useRef } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import {
  AlertCircle,
  Check,
  Cpu,
  Download,
  HardDrive,
  ShieldCheck,
  Wifi,
} from 'lucide-react-native'
import { Button } from '../../../components/ui/Controls'

export interface CoachModelStatusColors {
  canvas: string
  ink: string
  quiet: string
  surface: string
  line: string
  plum: string
  onPlum: string
  featured: string
  onFeatured: string
}

export type CoachModelStatus =
  | 'checking'
  | 'download'
  | 'loading'
  | 'ready'
  | 'generating'
  | 'error'
  | 'unavailable'

export function CoachModelStatusCard({
  status,
  progress,
  progressPhase,
  modelDownloadGB,
  progressionOnly,
  hasProgressionModel,
  notice,
  compact,
  colors: c,
  onDownload,
  onCancel,
  onRetry,
  retryDownload = false,
}: {
  status: CoachModelStatus
  progress: number
  progressPhase: 'download' | 'verify'
  modelDownloadGB: string
  progressionOnly: boolean
  hasProgressionModel: boolean
  notice: string
  compact: boolean
  colors: CoachModelStatusColors
  onDownload: () => void
  onCancel: () => void
  onRetry: () => void
  retryDownload?: boolean
}) {
  const sawDownload = useRef(false)
  useEffect(() => {
    if (status === 'checking' && progressPhase === 'download') {
      sawDownload.current = true
    } else if (status === 'ready' || status === 'download') {
      sawDownload.current = false
    }
  }, [status, progressPhase])

  const clampedProgress = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0
  const pct = Math.round(clampedProgress * 100)
  const totalGB = Number.parseFloat(modelDownloadGB)
  const downloadedGB =
    Number.isFinite(totalGB) && clampedProgress > 0 ? (totalGB * clampedProgress).toFixed(2) : null

  if (status === 'download') {
    const scopeLabel = progressionOnly
      ? 'the 0.5B progression model and adapter'
      : hasProgressionModel
        ? 'AI Coach and progression review'
        : 'AI Coach'

    return (
      <View
        style={{
          borderColor: c.line,
          borderWidth: 1,
          borderRadius: 15,
          padding: 14,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: c.featured,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Download size={18} color={c.onFeatured} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              accessibilityRole="header"
              style={{ color: c.ink, fontFamily: 'DM Sans Semibold', fontSize: 16, lineHeight: 21 }}
            >
              Download AI Coach
            </Text>
            <Text style={{ color: c.quiet, fontFamily: 'DM Sans', fontSize: 12 }}>
              One-time setup · {modelDownloadGB} GB
            </Text>
          </View>
        </View>

        <Text style={{ color: c.quiet, fontFamily: 'DM Sans', fontSize: 13, lineHeight: 20 }}>
          Download {scopeLabel} to run privately on your device. Once installed, Coach works
          completely offline.
        </Text>

        <View
          style={{
            borderTopWidth: 1,
            borderColor: c.line,
            paddingTop: 10,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <Wifi size={15} color={c.plum} />
            <Text
              style={{
                flex: 1,
                color: c.quiet,
                fontFamily: 'DM Sans',
                fontSize: 12,
                lineHeight: 17,
              }}
            >
              Wi-Fi recommended. Extra free space is needed during verification.
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <HardDrive size={15} color={c.plum} />
            <Text
              style={{
                flex: 1,
                color: c.quiet,
                fontFamily: 'DM Sans',
                fontSize: 12,
                lineHeight: 17,
              }}
            >
              You can remove downloaded model files anytime from Coach history.
            </Text>
          </View>
        </View>

        {!!notice && (
          <Text
            selectable
            accessibilityLiveRegion="polite"
            style={{ color: c.quiet, fontFamily: 'DM Sans', fontSize: 13, lineHeight: 18 }}
          >
            {notice}
          </Text>
        )}

        <Button shape="pill" onPress={onDownload}>
          {`Download model (${modelDownloadGB} GB)`}
        </Button>
      </View>
    )
  }

  if (status === 'checking' || status === 'loading') {
    const isDownloading = status === 'checking' && progressPhase === 'download'
    const isVerifying = status === 'checking' && progressPhase === 'verify'
    const isLoading = status === 'loading'
    const StageIcon = isDownloading ? Download : isVerifying ? ShieldCheck : Cpu

    const title = isDownloading
      ? 'Downloading AI Coach'
      : isVerifying
        ? 'Verifying model files'
        : 'Starting AI Coach'

    const subtitle = isDownloading
      ? downloadedGB
        ? `${downloadedGB} of ${modelDownloadGB} GB`
        : 'Connecting to download host…'
      : isVerifying
        ? pct > 0
          ? `Checking integrity · ${pct}%`
          : 'Checking saved model files…'
        : 'Loading model into device memory…'

    const showDeterminateBar = status === 'checking' && clampedProgress > 0
    const fillPercent = isLoading ? 92 : showDeterminateBar ? Math.max(4, pct) : 18

    if (compact) {
      return (
        <View
          style={{
            backgroundColor: c.surface,
            borderColor: c.line,
            borderWidth: 1,
            borderRadius: 18,
            paddingHorizontal: 14,
            paddingVertical: 12,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ActivityIndicator size="small" color={c.plum} />
            <View style={{ flex: 1, gap: 1 }}>
              <Text
                accessibilityLiveRegion="polite"
                style={{ color: c.ink, fontFamily: 'DM Sans Semibold', fontSize: 13 }}
              >
                {title}
                {status === 'checking' && pct > 0 ? ` · ${pct}%` : ''}
              </Text>
              <Text style={{ color: c.quiet, fontFamily: 'DM Sans', fontSize: 12 }}>
                {subtitle}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={onCancel}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 12,
                backgroundColor: c.canvas,
                borderWidth: 1,
                borderColor: c.line,
              }}
            >
              <Text style={{ color: c.ink, fontFamily: 'DM Sans Medium', fontSize: 12 }}>
                Cancel
              </Text>
            </Pressable>
          </View>
          <View
            style={{
              height: 5,
              borderRadius: 3,
              backgroundColor: c.canvas,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                height: '100%',
                width: `${fillPercent}%`,
                borderRadius: 3,
                backgroundColor: c.plum,
                opacity: showDeterminateBar ? 1 : 0.55,
              }}
            />
          </View>
        </View>
      )
    }

    const steps = sawDownload.current
      ? [
          {
            label: 'Download',
            state: isDownloading ? 'active' : 'done',
          },
          {
            label: 'Verify',
            state: isDownloading ? 'pending' : isVerifying ? 'active' : 'done',
          },
          {
            label: 'Load',
            state: isLoading ? 'active' : 'pending',
          },
        ]
      : [
          {
            label: 'Verify files',
            state: isVerifying ? 'active' : 'done',
          },
          {
            label: 'Load model',
            state: isLoading ? 'active' : 'pending',
          },
          {
            label: 'Ready',
            state: 'pending',
          },
        ]

    const hint = isDownloading
      ? 'Keep the app open while downloading. Runs completely offline once installed.'
      : isVerifying
        ? 'Checking file integrity so the model runs safely on your device.'
        : 'Warming up the on-device model. This usually takes a few seconds.'

    return (
      <View
        style={{
          backgroundColor: c.surface,
          borderColor: c.line,
          borderWidth: 1,
          borderRadius: 22,
          padding: 20,
          gap: 16,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: c.canvas,
              borderColor: c.line,
              borderWidth: 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <StageIcon size={20} color={c.plum} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={{ color: c.ink, fontFamily: 'DM Sans Semibold', fontSize: 17, lineHeight: 22 }}
            >
              {title}
            </Text>
            <Text style={{ color: c.quiet, fontFamily: 'DM Sans', fontSize: 13 }}>{subtitle}</Text>
          </View>
          {status === 'checking' && pct > 0 ? (
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 12,
                backgroundColor: c.canvas,
                borderColor: c.line,
                borderWidth: 1,
              }}
            >
              <Text style={{ color: c.plum, fontFamily: 'DM Sans Semibold', fontSize: 13 }}>
                {pct}%
              </Text>
            </View>
          ) : (
            <ActivityIndicator size="small" color={c.plum} />
          )}
        </View>

        <View
          accessibilityRole="progressbar"
          accessibilityValue={showDeterminateBar ? { min: 0, max: 100, now: pct } : undefined}
          style={{
            height: 8,
            borderRadius: 4,
            backgroundColor: c.canvas,
            borderWidth: 1,
            borderColor: c.line,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              height: '100%',
              width: `${fillPercent}%`,
              borderRadius: 4,
              backgroundColor: c.plum,
              opacity: showDeterminateBar ? 1 : 0.55,
            }}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {steps.map((step) => {
            const active = step.state === 'active'
            const done = step.state === 'done'
            return (
              <View
                key={step.label}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  paddingVertical: 7,
                  paddingHorizontal: 8,
                  borderRadius: 12,
                  backgroundColor: c.canvas,
                  borderWidth: 1,
                  borderColor: active ? c.plum : c.line,
                }}
              >
                {done ? (
                  <Check size={13} color={c.plum} />
                ) : (
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: active ? c.plum : c.line,
                    }}
                  />
                )}
                <Text
                  numberOfLines={1}
                  style={{
                    color: active || done ? c.ink : c.quiet,
                    fontFamily: active ? 'DM Sans Semibold' : 'DM Sans',
                    fontSize: 12,
                  }}
                >
                  {step.label}
                </Text>
              </View>
            )
          })}
        </View>

        <Text style={{ color: c.quiet, fontFamily: 'DM Sans', fontSize: 12, lineHeight: 18 }}>
          {hint}
        </Text>

        <Button variant="ghost" density="compact" onPress={onCancel}>
          Cancel
        </Button>
      </View>
    )
  }

  if (status === 'error' || status === 'unavailable') {
    const isUnavailable = status === 'unavailable'
    return (
      <View
        style={{
          backgroundColor: c.surface,
          borderColor: c.line,
          borderWidth: 1,
          borderRadius: 22,
          padding: 20,
          gap: 14,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 13,
              backgroundColor: c.canvas,
              borderColor: c.line,
              borderWidth: 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AlertCircle size={20} color={c.plum} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              accessibilityRole="header"
              style={{ color: c.ink, fontFamily: 'DM Sans Semibold', fontSize: 17 }}
            >
              {isUnavailable ? 'AI Coach unavailable' : 'Couldn’t start AI Coach'}
            </Text>
          </View>
        </View>

        <Text
          selectable
          accessibilityLiveRegion="polite"
          style={{ color: c.quiet, fontFamily: 'DM Sans', fontSize: 14, lineHeight: 20 }}
        >
          {notice ||
            (isUnavailable
              ? 'This device cannot run the on-device AI Coach model.'
              : 'Something went wrong while preparing the local model.')}
        </Text>

        {!isUnavailable && (
          <Button variant="secondary" onPress={retryDownload ? onDownload : onRetry}>
            {retryDownload && notice.includes('Free up storage')
              ? 'Retry after freeing space'
              : retryDownload
                ? 'Retry download'
                : 'Try again'}
          </Button>
        )}
      </View>
    )
  }

  return null
}
