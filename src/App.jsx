import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import './App.css'

// ============================================================
// 오늘의 곡 설정
// ------------------------------------------------------------
// START_DATE : 1번 곡이 올라가는 날 (YYYY-MM-DD, 한국 시간 기준)
// 아래 recommendations 배열의 "순서"가 곧 1번, 2번, 3번... 입니다.
// 매일 자정(한국 시간)이 지나면 다음 곡이 자동으로 오늘의 곡이 돼요.
// 곡을 추가할 때는 배열의 "맨 아래"에 붙이세요. (순서가 바뀌면 번호도 바뀝니다)
// ============================================================
const START_DATE = '2026-12-10'

// ============================================================
// 첫 화면 영상 주소
// ------------------------------------------------------------
// 방법 A) public 폴더에 intro.mp4 를 넣었다면 -> '/intro.mp4'
// 방법 B) Firebase Storage 에 올렸다면 -> 다운로드 URL 전체를 붙여넣기
// ============================================================
const INTRO_VIDEO_URL = '/intro.mp4' // 컴퓨터(가로 화면)용
const INTRO_VIDEO_URL_MOBILE = '/intro-mobile.mp4' // 모바일(세로 화면)용

const recommendations = [
  // noteType은 'review' | 'custom' | 'lyric' 중 하나 선택
  {
    title: 'EVERYTHING',
    artist: '검정치마',
    spotifyId: '4vb7g4GrE9cOrhEzUWadN8',
    notes: [
      { type: 'review', text: '사랑할때 들으면 You are my everything\n이별을때 들으면 You were my everything..' }
    ]
  },
  {
    title: 'seasons',
    artist: 'wave to earth',
    spotifyId: '5VBjyOQzqlPNgdRPMM6prF',
    notes: [
    { type: 'lyric', text: 'I can\'t be your love...' }
    ]
  },
  {
    title: 'Square (2017)',
    artist: '백예린',
    spotifyId: '0WZhf0isd4av5qlFfKknC3',
    notes: [
    { type: 'review', text: '저 이노래 외국유명 팝송인줄알고 1달동안 똥꼬쇼하면서 찾다가 음악찾기어플로 찾음...' }
    ]
  },
  {
    title: '꽃피는 봄이오면',
    artist: 'BMK',
    spotifyId: '1P5Ijjvm4fIpFs1hyArWSW',
    notes: [
    { type: 'review', text: '가사가 마음에 와닿는 걸 보니 나이가 든 것 같다.' }
    ]
  },
  {
    title: '숲',
    artist: '최유리',
    spotifyId: '33xRp6ZX1DKraRFHR9ZDck',
    notes: [
    { type: 'custom', text: '엄마, 아빠가 생각나는 곡... 오랜만에 전화 한통 드려야겠다.' }
    ]
  },
  {
    title: 'Until I Found You',
    artist: 'Stephen Sanchez',
    spotifyId: '0T5iIrXA4p5GsubkhuBIKV',
    notes: [
    { type: 'lyric', text: 'I would never fall unless it is you I fall into' }
    ]
  },
{
  title: '좋은 밤 좋은 꿈',
  artist: '너드커넥션',
  spotifyId: '3s761CQaziQ0GEN1yUkIsG',
  notes: [
    { type: 'review', text: '롤만할거같이 생겨놓고 존나 감성있게 잘만드네' },
    { type: 'lyric', text: '"저 많은 별을 다 세어보아도,\n그대 마음은 헤아릴 수 없어요."' }
    ]
},
{
  title: 'Nandemonaiya',
  artist: 'RADWIMPS',
  spotifyId: '7dEfa89dZfo6CQPdsgGCF6',
  notes: [
    { type: 'review', text: '“Kimi no namae wa”' }
    ]
},
{
  title: 'Pretender',
  artist: 'OFFICIAL HIGE DANDISM',
  spotifyId: '1OBAWkIciXl8rmbKtrp9ZG',
  notes: [
    { type: 'custom', text: '무슨 말인지 모르겠지만 일단 신남' }
    ]
},
{
  title: '애열',
  artist: '이희상',
  spotifyId: '467zSU1hr4OF3Zq5zVX3Dt',
  notes: [
    { type: 'introduce', text: 'Here With  Me랑은 같은 샘플이고 두 곡 다 전혀 문제가 없는 곡' }
    ]
},
{
  title: '은방울',
  artist: 'DANIEL',
  spotifyId: '4gAIUEY7VkeiKQOPwIYaYb',
  notes: [
    { type: 'review', text: '우리 조금만 더 성숙한 시기에 만날걸 그랬다.' }
    ]
},
{
    title: '밤, 바다',
    artist: '최유리',
    spotifyId: '7zkut02u2ekBqbZeT395YF',
    notes: [
    { type: 'lyric', text: '\"고마웠어 내 어린 밤들아.\"\n\"내가 옆에 있을게 넌 말없이 그냥 울어도 돼.\"' }
    ]
  },
  {
  title: 'Antifreeze',
  artist: '검정치마',
  spotifyId: '745W6tNeXVKjskHoCsMJvV',
  notes: [
    { type: 'review', text: '롤만할거같이 생겨놓고 존나 감성있게 잘만드네' }
    ]
},


]

const noteLabels = {
  review: '주인장이 뽑은 최고의 감상평',
  lyric: '주목할 만한 가사',
  custom: '주인장의 감상평',
  introduce: '곡 설명',
}

const initialSubmission = {
  nickname: '',
  song: '',
  story: '',
}

const featuredStories = {
  '4vb7g4GrE9cOrhEzUWadN8': [
    {
      id: 'samchogoryeo-everything',
      nickname: '삼초고려',
      story:
        '이 노래를 들으면서 그 사람과 사랑을 시작했고 그 사랑이 끝났을 때도 이 노래를 들었습니다. 함께 같은 시간을 보내줘서 고마워 행복하게 잘지내!',
    },
  ],
}

// 한국 시간 기준 오늘 날짜 (YYYY-MM-DD)
function todayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
  }).format(new Date())
}

// 두 날짜(YYYY-MM-DD) 사이의 일수 차이
function daysBetween(startKey, endKey) {
  const start = new Date(`${startKey}T00:00:00Z`)
  const end = new Date(`${endKey}T00:00:00Z`)
  return Math.round((end - start) / 86400000)
}

// 오늘이 몇 번째 곡인지 (0부터 시작하는 인덱스)
// - 시작일 전이면 0번(1번 곡)
// - 곡이 모자라면 마지막 곡에서 멈춤 (새 곡을 추가하면 자동으로 이어짐)
function getTodayIndex() {
  // 개발 모드(npm run dev)에서만 동작해요. 배포본에서는 무시돼요.
  // 주소 뒤에 ?day=30 을 붙이면 30번째 곡까지 공개된 상태로 볼 수 있어요.
  if (import.meta.env.DEV) {
    const param = new URLSearchParams(window.location.search).get('day')
    const n = Number(param)
    if (param && Number.isInteger(n) && n >= 1) {
      return Math.min(n, recommendations.length) - 1
    }
  }

  const diff = daysBetween(START_DATE, todayKey())
  return Math.min(Math.max(diff, 0), recommendations.length - 1)
}

// 번호를 01, 02 형태로
function formatNumber(index) {
  return String(index + 1).padStart(2, '0')
}

function findKnownSong(songName) {
  const normalized = songName.toLowerCase().replace(/\s+/g, '')

  return recommendations.find((item) => {
    const title = item.title.toLowerCase().replace(/\s+/g, '')
    const artistAndTitle = `${item.artist}-${item.title}`
      .toLowerCase()
      .replace(/\s+/g, '')

    return normalized === title || normalized === artistAndTitle
  })
}

function App() {
  const todayIndex = getTodayIndex()
  
  const [selectedIndex, setSelectedIndex] = useState(todayIndex)
  const [visibleCount, setVisibleCount] = useState(10)
  const [user, setUser] = useState(null)
  const [liked, setLiked] = useState(false)
  const [likeCount, setLikeCount] = useState(0)
  const [storyLikes, setStoryLikes] = useState({}) // { [storyId]: { liked, count } }
  const [likeLoading, setLikeLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [hasEntered, setHasEntered] = useState(false)
  const [introStarted, setIntroStarted] = useState(false) // 입장 버튼을 눌렀는지
  const introVideoRef = useRef(null)
  // 접속한 화면이 모바일 크기(700px 이하)면 모바일용 영상을 써요. 처음 한 번만 정해요.
  const [introSrc] = useState(() =>
    window.matchMedia('(max-width: 700px)').matches
      ? INTRO_VIDEO_URL_MOBILE
      : INTRO_VIDEO_URL,
  )
  const [showSubmitForm, setShowSubmitForm] = useState(false)
  const [submission, setSubmission] = useState(initialSubmission)
  const [submissionLoading, setSubmissionLoading] = useState(false)
  const [submissionMessage, setSubmissionMessage] = useState('')
  const [stories, setStories] = useState(
    featuredStories[recommendations[todayIndex].spotifyId] || [],
  )
  const [storiesLoading, setStoriesLoading] = useState(false)

  const music = recommendations[selectedIndex]
  const isToday = selectedIndex === todayIndex

  // 지난 곡 목록: 오늘 곡까지만 공개 (미래 곡은 숨김), 최신순
  const archive = recommendations
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.index <= todayIndex)
    .reverse()
    const visibleArchive = archive.slice(0, visibleCount)

  // ---------- 익명 로그인 ----------
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser)
      } else {
        signInAnonymously(auth).catch(() => {
          setMessage('좋아요 기능에 연결하지 못했습니다.')
        })
      }
    })

    return unsubscribe
  }, [])

  // ---------- 선택한 곡의 좋아요 ----------
  useEffect(() => {
    if (!user) return

    async function loadLikes() {
      setLikeLoading(true)

      try {
        const likeId = `${music.spotifyId}_${user.uid}`

        const [myLike, allLikes] = await Promise.all([
          getDoc(doc(db, 'likes', likeId)),
          getCountFromServer(
            query(
              collection(db, 'likes'),
              where('albumId', '==', music.spotifyId),
            ),
          ),
        ])

        setLiked(myLike.exists())
        setLikeCount(allLikes.data().count)
        setMessage('')
      } catch {
        setMessage('좋아요 정보를 불러오지 못했습니다.')
      } finally {
        setLikeLoading(false)
      }
    }

    loadLikes()
  }, [music.spotifyId, user])

  // ---------- 선택한 곡의 사연 ----------
  useEffect(() => {
    let cancelled = false

    async function loadStories() {
      setStoriesLoading(true)
      try {
        const storySnapshot = await getDocs(
          query(
            collection(db, 'songSubmissions'),
            where('songId', '==', music.spotifyId),
          ),
        )

        if (!cancelled) {
          const savedStories = storySnapshot.docs
            .map((item) => ({ id: item.id, ...item.data() }))
            .sort((first, second) => {
              const firstTime = first.createdAt?.toMillis?.() || 0
              const secondTime = second.createdAt?.toMillis?.() || 0
              return secondTime - firstTime
            })
          setStories([
            ...(featuredStories[music.spotifyId] || []),
            ...savedStories,
          ])
        }
      } catch {
        if (!cancelled) setStories(featuredStories[music.spotifyId] || [])
      } finally {
        if (!cancelled) setStoriesLoading(false)
      }
    }

    loadStories()
    return () => {
      cancelled = true
    }
  }, [music.spotifyId])

  // ---------- 사연 공감 ----------
  useEffect(() => {
    if (!user || stories.length === 0) return

    async function loadStoryLikes() {
      try {
        const entries = await Promise.all(
          stories.map(async (story) => {
            const likeId = `${story.id}_${user.uid}`

            const [myLike, allLikes] = await Promise.all([
              getDoc(doc(db, 'storyLikes', likeId)),
              getCountFromServer(
                query(
                  collection(db, 'storyLikes'),
                  where('storyId', '==', story.id),
                ),
              ),
            ])

            return [
              story.id,
              { liked: myLike.exists(), count: allLikes.data().count },
            ]
          }),
        )

        setStoryLikes((current) => ({
          ...current,
          ...Object.fromEntries(entries),
        }))
      } catch {
        // 공감 정보는 실패해도 화면 흐름을 막지 않도록 조용히 넘어감
      }
    }

    loadStoryLikes()
  }, [stories, user])

  async function addLike() {
    if (!user || liked) return

    try {
      const likeId = `${music.spotifyId}_${user.uid}`

      await setDoc(doc(db, 'likes', likeId), {
        albumId: music.spotifyId,
        title: music.title,
        artist: music.artist,
        userId: user.uid,
        createdAt: serverTimestamp(),
      })

      setLiked(true)
      setLikeCount((currentCount) => currentCount + 1)
    } catch {
      setMessage('좋아요 저장에 실패했습니다. 다시 시도해 주세요.')
    }
  }

  async function addStoryLike(storyId) {
    if (!user || storyLikes[storyId]?.liked) return

    try {
      const likeId = `${storyId}_${user.uid}`

      await setDoc(doc(db, 'storyLikes', likeId), {
        storyId,
        userId: user.uid,
        createdAt: serverTimestamp(),
      })

      setStoryLikes((current) => ({
        ...current,
        [storyId]: {
          liked: true,
          count: (current[storyId]?.count || 0) + 1,
        },
      }))
    } catch {
      setMessage('공감 저장에 실패했습니다. 다시 시도해 주세요.')
    }
  }

  // 지난 곡 목록에서 곡 선택
  function selectSong(index) {
    setSelectedIndex(index)
    setMessage('')
    setShowSubmitForm(false)

    document
      .querySelector('.music-column')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function updateSubmission(event) {
    const { name, value } = event.target

    setSubmission((currentSubmission) => ({
      ...currentSubmission,
      [name]: value,
    }))
  }

  async function submitRecommendation(event) {
    event.preventDefault()

    const nextSubmission = {
      nickname: submission.nickname.trim(),
      song: submission.song.trim(),
      story: submission.story.trim(),
    }

    if (
      !nextSubmission.nickname ||
      !nextSubmission.song ||
      !nextSubmission.story
    ) {
      setSubmissionMessage('닉네임, 노래, 사연을 모두 작성해 주세요.')
      return
    }

    if (!user) {
      setSubmissionMessage('저장 연결을 준비 중입니다. 잠시 후 다시 눌러주세요.')
      return
    }

    setSubmissionLoading(true)

    try {
      const day = todayKey()
      const dailySubmissionRef = doc(db, 'dailySongSubmissions', `${day}_${user.uid}`)
      const knownSong = findKnownSong(nextSubmission.song)

      await runTransaction(db, async (transaction) => {
        const alreadySubmitted = await transaction.get(dailySubmissionRef)

        if (alreadySubmitted.exists()) {
          throw new Error('daily-limit')
        }

        const newSubmissionRef = doc(collection(db, 'songSubmissions'))
        transaction.set(newSubmissionRef, {
          ...nextSubmission,
          songId: knownSong?.spotifyId || null,
          songTitle: knownSong?.title || nextSubmission.song,
          songArtist: knownSong?.artist || '',
          userId: user.uid,
          createdAt: serverTimestamp(),
        })
        transaction.set(dailySubmissionRef, {
          userId: user.uid,
          submittedAt: serverTimestamp(),
        })
      })

      setSubmission(initialSubmission)
      setSubmissionMessage(
        knownSong
          ? '추천과 사연이 저장됐어요. 같은 곡 아래에 함께 표시됩니다.'
          : '추천이 저장됐어요. 등록된 곡 목록에 추가하면 메인 화면에서도 사연을 볼 수 있어요.',
      )
    } catch (error) {
      if (error.message === 'daily-limit') {
        setSubmissionMessage('오늘은 이미 한 곡을 추천했어요. 내일 다시 추천해 주세요.')
      } else if (error.code === 'permission-denied') {
        setSubmissionMessage('Firebase 저장 권한이 막혀 있어요. Firestore 규칙을 확인해 주세요.')
      } else {
        setSubmissionMessage('추천 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.')
      }
    } finally {
      setSubmissionLoading(false)
    }
  }

  // ---------- 첫 화면: 입장 버튼 -> 소리와 함께 영상 재생 ----------
  // 버튼을 누르는 순간이 "사용자 동작"이라서 소리가 켜진 채로 재생할 수 있어요.
  // 영상은 버튼 뒤에서 미리 불러오고 있다가, 누르면 바로 재생돼요.
  // 영상이 끝나거나, 건너뛰기를 누르거나, 재생에 실패하면 메인 화면으로 넘어가요.
  if (!hasEntered) {
    const startIntro = () => {
      setIntroStarted(true)
      const video = introVideoRef.current
      if (!video) {
        setHasEntered(true)
        return
      }
      video.currentTime = 0
      video.play().catch(() => setHasEntered(true))
    }

    return (
      <main className="intro-video-screen">
        <video
          ref={introVideoRef}
          className="intro-video"
          src={introSrc}
          playsInline
          preload="auto"
          onEnded={() => setHasEntered(true)}
          onError={() => setHasEntered(true)}
        />

        {!introStarted ? (
          <div className="intro-start-layer">
            <button
              type="button"
              className="enter-button"
              onClick={startIntro}
            >
              추억 속으로 들어가기 <span>→</span>
            </button>
          </div>
        ) : (
          <div className="intro-controls">
            <button
              type="button"
              className="intro-button"
              onClick={() => setHasEntered(true)}
            >
              건너뛰기 →
            </button>
          </div>
        )}
      </main>
    )
  }

  // ---------- 메인 화면 ----------
  return (
    <main className="app">
      <section className="main-hero">
        <p className="eyebrow">ONE SONG A DAY</p>
        <h1>오늘의 한 곡</h1>
        <p>하루에 한 곡, 오늘의 마음에 닿는 노래를 건네요.</p>

        <div className="hero-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => setShowSubmitForm((currentValue) => !currentValue)}
          >
            노래 추천하기
          </button>
        </div>
      </section>

      <section className="content-layout">
        <div className="music-column">
          <section className="recommendation">
            <div className="album-area">
              <iframe
                key={music.spotifyId}
                title={`${music.title} 앨범`}
                src={`https://open.spotify.com/embed/track/${music.spotifyId}?utm_source=generator`}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
              />
            </div>

            <div className="description-area">
              <p className="category">
                {isToday ? "TODAY'S PICK" : 'PAST PICK'}
              </p>
              <p className="song-number">NO. {formatNumber(selectedIndex)}</p>
              <h2>{music.title}</h2>
              <p className="artist">{music.artist}</p>

              {music.notes.map((note, i) => (
                <p className="curator-note" key={i}>
                  <span className="curator-label">{noteLabels[note.type]}</span>
                  <span className="curator-text">{note.text}</span>
                </p>
              ))}

              <div className="button-group">
                <button
                  type="button"
                  className={liked ? 'like-button liked' : 'like-button'}
                  onClick={addLike}
                  disabled={!user || liked || likeLoading}
                >
                  {likeLoading
                    ? '좋아요 불러오는 중...'
                    : liked
                      ? `♥ 좋아요 완료 · ${likeCount}`
                      : `♡ 좋아요 · ${likeCount}`}
                </button>

                {!isToday && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => selectSong(todayIndex)}
                  >
                    오늘의 곡으로 돌아가기
                  </button>
                )}
              </div>

              {message && <p className="message">{message}</p>}
            </div>
          </section>

          <section className="stories-card" aria-label={`${music.title} 사연`}>
            <div className="story-heading">
              <div>
                <p className="category">LISTENER STORIES</p>
                <h2>이 곡에 남겨진 이야기</h2>
              </div>
              <span>{stories.length}개의 사연</span>
            </div>
            <div
              className={
                stories.length > 2 ? 'story-window is-scrolling' : 'story-window'
              }
            >
              <div className="story-track">
                {stories.map((story) => (
                  <article className="story-item" key={story.id}>
                    <strong>{story.nickname}</strong>
                    <p>{story.story}</p>
                    <button
                      type="button"
                      className={
                        storyLikes[story.id]?.liked
                          ? 'story-like-button liked'
                          : 'story-like-button'
                      }
                      onClick={() => addStoryLike(story.id)}
                      disabled={!user || storyLikes[story.id]?.liked}
                    >
                      {storyLikes[story.id]?.liked ? '👍 공감함' : '👍 공감'} ·{' '}
                      {storyLikes[story.id]?.count ?? 0}
                    </button>
                  </article>
                ))}
              </div>
            </div>
            {storiesLoading && <p className="story-note">사연을 불러오는 중...</p>}
            {!storiesLoading && stories.length === 0 && (
              <p className="story-note">
                아직 남겨진 이야기가 없어요. 첫 번째 이야기를 남겨볼까요?
              </p>
            )}
          </section>

          {showSubmitForm && (
            <section className="submission-card">
              <div>
                <p className="category">SHARE YOUR SONG</p>
                <h2>노래 추천 제출</h2>
              </div>

              <form onSubmit={submitRecommendation}>
                <label>
                  닉네임
                  <input
                    type="text"
                    name="nickname"
                    value={submission.nickname}
                    onChange={updateSubmission}
                    placeholder="예: 여름밤"
                  />
                </label>

                <label>
                  노래
                  <input
                    type="text"
                    name="song"
                    value={submission.song}
                    onChange={updateSubmission}
                    placeholder="예: EVERYTHING 또는 검정치마 - EVERYTHING"
                  />
                </label>

                <p className="form-note">
                  등록된 곡 제목을 입력하면 해당 곡 아래에 사연이 쌓입니다. 새 곡도 저장되며, 곡 목록에 추가한 뒤 메인 화면에 표시할 수 있어요.
                </p>

                <label>
                  사연 또는 감상평
                  <textarea
                    name="story"
                    value={submission.story}
                    onChange={updateSubmission}
                    placeholder="이 노래에 대한 사연 또는 감상평을 적어주세요."
                    rows="5"
                  />
                </label>

                <button type="submit" disabled={submissionLoading}>
                  {submissionLoading ? '저장 중...' : '추천 제출하기'}
                </button>
              </form>

              {submissionMessage && (
                <p className="submission-message">{submissionMessage}</p>
              )}
            </section>
          )}
        </div>

        {/* ---------- 오른쪽: 지난 추천곡 리스트 ---------- */}
        <aside className="ranking-card archive-card">
          <div className="ranking-header">
            <p className="category">ARCHIVE</p>
            <h2>지난 추천곡</h2>
            <p className="archive-count">지금까지 {archive.length}곡</p>
          </div>

          <ol className="ranking-list archive-list">
            {visibleArchive.map((item) => (
              <li key={item.spotifyId}>
                <button
                  type="button"
                  className={
                    item.index === selectedIndex
                      ? 'ranking-item-button active'
                      : 'ranking-item-button'
                  }
                  onClick={() => selectSong(item.index)}
                >
                  <span className="rank-number">{formatNumber(item.index)}</span>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.artist}</p>
                  </div>
                  {item.index === todayIndex && (
                    <span className="today-badge">TODAY</span>
                  )}
                </button>
              </li>
            ))}
                    </ol>

          {archive.length > 10 && (
            <div className="archive-more">
              {visibleCount < archive.length && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setVisibleCount((count) => count + 10)}
                >
                  더보기 ({archive.length - visibleCount}곡 남음)
                </button>
              )}
              {visibleCount > 10 && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setVisibleCount(10)}
                >
                  접기
                </button>
              )}
            </div>
          )}
        </aside>
      </section>
    </main>
  )
}

export default App
