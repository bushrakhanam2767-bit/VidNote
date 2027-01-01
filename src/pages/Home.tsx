import type { ProcessVideoResponse } from "@/lib/api"
import { VideoInputSection } from "@/components/video-input"
import {
  GeneratedNotesGrid,
  RecentVideosSection,
} from "@/components/dashboard-library"

interface HomeProps {
  initialVideoUrl?: string
  onNavigate?: (page: string) => void
  onOpenVideo?: (videoId: string) => void
  onOpenNotes?: (
    videoId: string,
    videoTitle?: string,
    generated?: ProcessVideoResponse,
  ) => void
}

const features = [
  {
    title: "AI-powered summaries",
    description: "Turn long YouTube videos into concise, structured notes in seconds.",
  },
  {
    title: "Timestamped notes",
    description: "Every note is linked to a precise moment in the video for instant reference.",
  },
  {
    title: "Interactive learning",
    description: "Revisit key concepts with smartly organized video chapters and highlights.",
  },
]

function Home({ initialVideoUrl, onNavigate, onOpenVideo, onOpenNotes }: HomeProps) {
  return (
    <div className="bg-[var(--background)] text-[var(--text-primary)]">
      <section className="relative px-4 py-16 sm:py-24 overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[url('https://images.unsplash.com/photo-1626814026160-2237a95fc5a0?q=80&w=2070&auto=format&fit=crop')] bg-cover bg-center opacity-15"></div>

        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-medium mb-8">
            <span className="relative -top-px h-2 w-2 rounded-full bg-indigo-500 animate-pulse"></span>
            Frontend Phase 1
          </div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight text-balance mb-6">
            Learn faster from every YouTube video.
          </h1>
          <p className="text-lg md:text-xl text-slate-600 max-w-2xl mx-auto mb-10 leading-relaxed">
            Turn any YouTube video into structured, timestamped notes with AI.
            Watch, capture key moments, and review what matters.
          </p>
        </div>

        <div className="max-w-3xl mx-auto">
          <VideoInputSection
            initialUrl={initialVideoUrl}
            onGenerateComplete={(_req, result) =>
              onOpenNotes?.(result.videoId, result.videoTitle, result)
            }
          />
        </div>
      </section>

      <section className="py-16 border-t border-slate-200 bg-slate-50/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <RecentVideosSection
            onOpenVideo={onOpenVideo}
            onViewAll={() => onNavigate?.("library")}
          />
          <GeneratedNotesGrid
            onOpenNote={(note) => onOpenNotes?.(note.videoId, note.title)}
          />
        </div>
      </section>

      <section className="py-24 border-y border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold tracking-tight mb-4">Everything you need to learn</h2>
            <p className="text-slate-600 max-w-2xl mx-auto">Capture insights, organize chapters, and revisit key moments — all in one place.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="p-8 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:shadow-lg transition-all group"
              >
                <div className="w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center mb-6 group-hover:bg-indigo-600 transition-colors">
                  <svg className="w-6 h-6 text-indigo-600 group-hover:text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    {feature.title === "AI-powered summaries" && (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    )}
                    {feature.title === "Timestamped notes" && (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    )}
                    {feature.title === "Interactive learning" && (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    )}
                  </svg>
                </div>
                <h3 className="text-xl font-bold mb-3">{feature.title}</h3>
                <p className="text-slate-600 leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}

export default Home
export type { HomeProps }
