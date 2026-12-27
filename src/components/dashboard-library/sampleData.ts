import type { GeneratedNoteCardItem, VideoHistoryItem } from './types'

export const SAMPLE_RECENT_VIDEOS: ReadonlyArray<VideoHistoryItem> = [
  {
    id: 'vid-1',
    videoId: '8pDqJVdNa44',
    title: 'React Server Components & Modern App Architecture',
    channel: 'Web Dev Weekly',
    duration: '24:18',
    watchedAt: '2 hours ago',
    language: 'English',
    noteStyle: 'Detailed',
    isSaved: true,
    thumbnailUrl:
      'https://images.unsplash.com/photo-1633356122544-f134324a6cee?q=80&w=640&auto=format&fit=crop',
  },
  {
    id: 'vid-2',
    videoId: 'F2FmTdLtb_4',
    title: 'System Design: Caching, Load Balancing & Sharding',
    channel: 'ByteScale',
    duration: '18:45',
    watchedAt: 'Yesterday',
    language: 'Hinglish',
    noteStyle: 'Exam',
    isSaved: true,
    thumbnailUrl:
      'https://images.unsplash.com/photo-1555066931-4365d14bab8c?q=80&w=640&auto=format&fit=crop',
  },
  {
    id: 'vid-3',
    videoId: '9bZkp7q19f0',
    title: 'Tailwind CSS v4 Layout Patterns in Practice',
    channel: 'UI Mastery',
    duration: '15:10',
    watchedAt: '3 days ago',
    language: 'English',
    noteStyle: 'Step-by-step',
    isSaved: false,
    thumbnailUrl:
      'https://images.unsplash.com/photo-1587620962725-abab77b9d344?q=80&w=640&auto=format&fit=crop',
  },
]

export const SAMPLE_GENERATED_NOTES: ReadonlyArray<GeneratedNoteCardItem> = [
  {
    id: 'note-1',
    videoId: '8pDqJVdNa44',
    title: 'React Server Components & Modern App Architecture',
    channel: 'Web Dev Weekly',
    summaryPreview:
      'Covers server vs client boundaries, streaming SSR, zero-bundle server utilities, and practical data-fetching patterns.',
    keyPointsCount: 9,
    chaptersCount: 5,
    language: 'English',
    noteStyle: 'Detailed',
    createdAt: '2 hours ago',
    isSaved: true,
  },
  {
    id: 'note-2',
    videoId: 'F2FmTdLtb_4',
    title: 'System Design: Caching, Load Balancing & Sharding',
    channel: 'ByteScale',
    summaryPreview:
      'High-yield exam definitions for cache invalidation strategies, consistent hashing, and horizontal database partitioning.',
    keyPointsCount: 12,
    chaptersCount: 4,
    language: 'Hinglish',
    noteStyle: 'Exam',
    createdAt: 'Yesterday',
    isSaved: true,
  },
  {
    id: 'note-3',
    videoId: '9bZkp7q19f0',
    title: 'Tailwind CSS v4 Layout Patterns in Practice',
    channel: 'UI Mastery',
    summaryPreview:
      'Step-by-step breakdown of responsive grid templates, container spacing tokens, and accessible focus states.',
    keyPointsCount: 7,
    chaptersCount: 4,
    language: 'English',
    noteStyle: 'Step-by-step',
    createdAt: '3 days ago',
    isSaved: false,
  },
  {
    id: 'note-4',
    videoId: 'jNQXAC9IVRw',
    title: 'TypeScript Generics & Type Narrowing Essentials',
    channel: 'Code Craft',
    summaryPreview:
      'Quick TL;DR of generic constraints, discriminated unions, and infer patterns for clean component APIs.',
    keyPointsCount: 6,
    chaptersCount: 3,
    language: 'Hindi',
    noteStyle: 'Short',
    createdAt: '5 days ago',
    isSaved: true,
  },
]

export const SAMPLE_VIDEO_HISTORY: ReadonlyArray<VideoHistoryItem> = [
  ...SAMPLE_RECENT_VIDEOS,
  {
    id: 'vid-4',
    videoId: 'jNQXAC9IVRw',
    title: 'TypeScript Generics & Type Narrowing Essentials',
    channel: 'Code Craft',
    duration: '12:30',
    watchedAt: '5 days ago',
    language: 'Hindi',
    noteStyle: 'Short',
    isSaved: true,
  },
  {
    id: 'vid-5',
    videoId: 'dQw4w9WgXcQ',
    title: 'Building Accessible Forms & Keyboard Navigation',
    channel: 'A11y Project',
    duration: '21:05',
    watchedAt: '1 week ago',
    language: 'English',
    noteStyle: 'Step-by-step',
    isSaved: false,
  },
  {
    id: 'vid-6',
    videoId: 'M7lc1UVf-VE',
    title: 'Database Indexing & Query Optimization Basics',
    channel: 'Backend Guild',
    duration: '28:40',
    watchedAt: '2 weeks ago',
    language: 'Hinglish',
    noteStyle: 'Detailed',
    isSaved: true,
  },
]
