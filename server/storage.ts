import { 
  type User, 
  type InsertUser,
  type Bookmark,
  type InsertBookmark,
  type ReadingPosition,
  type InsertReadingPosition,
  type UserPreferences,
  type InsertUserPreferences,
  type Book,
  type BookInsert,
  type QnaSession,
  type InsertQnaSession,
  type QnaQuestion,
  type InsertQnaQuestion,
  users,
  bookmarks,
  readingPosition,
  userPreferences,
  booksTable,
  qnaSessions,
  qnaQuestions,
  recitationAttempts,
  userProgress,
  quizResults,
  dailyChallenges,
  type RecitationAttempt,
  type InsertRecitationAttempt,
  type UserProgress,
  type InsertUserProgress,
  type QuizResult,
  type InsertQuizResult,
  type DailyChallenge,
  type InsertDailyChallenge,
  learningProgress,
  vocabProgress,
  type LearningProgress,
  type InsertLearningProgress,
  type VocabProgress,
  type InsertVocabProgress
} from "../shared/schema.js";
import { db } from "./db.js";
import { eq, and, desc } from "drizzle-orm";

export interface IStorage {
  // User methods
  getUser(id: number): Promise<User | undefined>;
  getUserBySessionId(sessionId: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: number, fields: Partial<User>): Promise<User>;
  getLeaderboard(limit?: number): Promise<{ user: User; progress: UserProgress }[]>;

  // Bookmark methods
  getBookmarks(userId: number): Promise<Bookmark[]>;
  createBookmark(bookmark: InsertBookmark): Promise<Bookmark>;
  deleteBookmark(id: number, userId: number): Promise<void>;
  checkBookmarkExists(userId: number, surahNumber: number, ayahNumber: number): Promise<boolean>;

  // Reading position methods
  getReadingPosition(userId: number): Promise<ReadingPosition | undefined>;
  upsertReadingPosition(position: InsertReadingPosition): Promise<ReadingPosition>;

  // User preferences methods
  getUserPreferences(userId: number): Promise<UserPreferences | undefined>;
  upsertUserPreferences(preferences: InsertUserPreferences): Promise<UserPreferences>;

  // Books methods
  getAllBooks(): Promise<Book[]>;
  createBook(book: BookInsert): Promise<Book>;

  getQnaSessions(): Promise<QnaSession[]>;
  createQnaSession(session: InsertQnaSession): Promise<QnaSession>;
  listQnaQuestions(sessionId: number): Promise<QnaQuestion[]>;
  createQnaQuestion(q: InsertQnaQuestion): Promise<QnaQuestion>;
  moderateQnaQuestion(id: number, fields: Partial<Pick<QnaQuestion, 'answered' | 'hidden' | 'answer'>>): Promise<QnaQuestion | undefined>;

  // Kids Learning Methods
  createRecitationAttempt(attempt: InsertRecitationAttempt): Promise<RecitationAttempt>;
  getRecitationAttempts(userId: number, surahNumber?: number): Promise<RecitationAttempt[]>;
  
  getUserProgress(userId: number): Promise<UserProgress | undefined>;
  updateUserProgress(progress: InsertUserProgress): Promise<UserProgress>;
  
  createQuizResult(result: InsertQuizResult): Promise<QuizResult>;
  getQuizResults(userId: number): Promise<QuizResult[]>;
  
  getDailyChallenge(userId: number, date: Date): Promise<DailyChallenge | undefined>;
  updateDailyChallenge(challenge: InsertDailyChallenge): Promise<DailyChallenge>;

  // Adult Learning Center Methods
  getLearningProgress(userId: number): Promise<LearningProgress | undefined>;
  upsertLearningProgress(progress: InsertLearningProgress): Promise<LearningProgress>;
  getVocabProgress(userId: number): Promise<VocabProgress[]>;
  upsertVocabProgress(progress: InsertVocabProgress): Promise<VocabProgress>;
}

export class DatabaseStorage implements IStorage {
  // User methods
  async getUser(id: number): Promise<User | undefined> {
    if (!db) return undefined;
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserBySessionId(sessionId: string): Promise<User | undefined> {
    if (!db) return undefined;
    const [user] = await db.select().from(users).where(eq(users.sessionId, sessionId));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    if (!db) throw new Error("Database not initialized");
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  // Bookmark methods
  async getBookmarks(userId: number): Promise<Bookmark[]> {
    if (!db) return [];
    return await db
      .select()
      .from(bookmarks)
      .where(eq(bookmarks.userId, userId))
      .orderBy(desc(bookmarks.createdAt));
  }

  async createBookmark(bookmark: InsertBookmark): Promise<Bookmark> {
    if (!db) throw new Error("Database not initialized");
    const [newBookmark] = await db
      .insert(bookmarks)
      .values(bookmark)
      .returning();
    return newBookmark;
  }

  async deleteBookmark(id: number, userId: number): Promise<void> {
    if (!db) return;
    await db
      .delete(bookmarks)
      .where(and(eq(bookmarks.id, id), eq(bookmarks.userId, userId)));
  }

  async checkBookmarkExists(userId: number, surahNumber: number, ayahNumber: number): Promise<boolean> {
    if (!db) return false;
    const [bookmark] = await db
      .select()
      .from(bookmarks)
      .where(
        and(
          eq(bookmarks.userId, userId),
          eq(bookmarks.surahNumber, surahNumber),
          eq(bookmarks.ayahNumber, ayahNumber)
        )
      );
    return !!bookmark;
  }

  // Reading position methods
  async getReadingPosition(userId: number): Promise<ReadingPosition | undefined> {
    if (!db) return undefined;
    const [position] = await db
      .select()
      .from(readingPosition)
      .where(eq(readingPosition.userId, userId));
    return position || undefined;
  }

  async upsertReadingPosition(position: InsertReadingPosition): Promise<ReadingPosition> {
    if (!db) throw new Error("Database not initialized");
    // Try to insert, on conflict update
    const [result] = await db
      .insert(readingPosition)
      .values({
        ...position,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: readingPosition.userId,
        set: {
          surahNumber: position.surahNumber,
          ayahNumber: position.ayahNumber,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }

  // User preferences methods
  async getUserPreferences(userId: number): Promise<UserPreferences | undefined> {
    if (!db) return undefined;
    const [preferences] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return preferences || undefined;
  }

  async upsertUserPreferences(preferences: InsertUserPreferences): Promise<UserPreferences> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .insert(userPreferences)
      .values({
        ...preferences,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          reciterIdentifier: preferences.reciterIdentifier,
          theme: preferences.theme,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }

  // Books methods
  async getAllBooks(): Promise<Book[]> {
    if (!db) return [];
    return await db
      .select()
      .from(booksTable)
      .orderBy(desc(booksTable.uploadedAt));
  }

  async createBook(book: BookInsert): Promise<Book> {
    if (!db) throw new Error("Database not initialized");
    const [newBook] = await db
      .insert(booksTable)
      .values(book)
      .returning();
    return newBook;
  }

  async getQnaSessions(): Promise<QnaSession[]> {
    if (!db) return [];
    return await db.select().from(qnaSessions).orderBy(qnaSessions.startsAt);
  }

  async createQnaSession(session: InsertQnaSession): Promise<QnaSession> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db.insert(qnaSessions).values(session).returning();
    return row;
  }

  async listQnaQuestions(sessionId: number): Promise<QnaQuestion[]> {
    if (!db) return [];
    return await db
      .select()
      .from(qnaQuestions)
      .where(eq(qnaQuestions.sessionId, sessionId))
      .orderBy(qnaQuestions.createdAt);
  }

  async createQnaQuestion(q: InsertQnaQuestion): Promise<QnaQuestion> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db.insert(qnaQuestions).values(q).returning();
    return row;
  }

  async moderateQnaQuestion(id: number, fields: Partial<Pick<QnaQuestion, 'answered' | 'hidden' | 'answer'>>): Promise<QnaQuestion | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db
      .update(qnaQuestions)
      .set({ ...fields })
      .where(eq(qnaQuestions.id, id))
      .returning();
    return row || undefined;
  }

  // Kids Learning Methods
  async createRecitationAttempt(attempt: InsertRecitationAttempt): Promise<RecitationAttempt> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db.insert(recitationAttempts).values(attempt).returning();
    return row;
  }

  async getRecitationAttempts(userId: number, surahNumber?: number): Promise<RecitationAttempt[]> {
    if (!db) return [];
    const condition = surahNumber
      ? and(eq(recitationAttempts.userId, userId), eq(recitationAttempts.surahNumber, surahNumber))
      : eq(recitationAttempts.userId, userId);
    return await db
      .select()
      .from(recitationAttempts)
      .where(condition)
      .orderBy(desc(recitationAttempts.date));
  }

  async getUserProgress(userId: number): Promise<UserProgress | undefined> {
    if (!db) return undefined;
    const [row] = await db.select().from(userProgress).where(eq(userProgress.userId, userId));
    return row || undefined;
  }

  async updateUserProgress(progress: InsertUserProgress): Promise<UserProgress> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db
      .insert(userProgress)
      .values(progress)
      .onConflictDoUpdate({
        target: userProgress.userId,
        set: { ...progress }
      })
      .returning();
    return row;
  }

  async createQuizResult(result: InsertQuizResult): Promise<QuizResult> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db.insert(quizResults).values(result).returning();
    return row;
  }

  async getQuizResults(userId: number): Promise<QuizResult[]> {
    if (!db) return [];
    return await db.select().from(quizResults).where(eq(quizResults.userId, userId)).orderBy(desc(quizResults.date));
  }

  async getDailyChallenge(userId: number, date: Date): Promise<DailyChallenge | undefined> {
    if (!db) return undefined;
    // Note: date comparison might need truncation depending on DB behavior, assuming exact match for now or handled by caller
    const [row] = await db
      .select()
      .from(dailyChallenges)
      .where(and(eq(dailyChallenges.userId, userId), eq(dailyChallenges.date, date)));
    return row || undefined;
  }

  async updateDailyChallenge(challenge: InsertDailyChallenge): Promise<DailyChallenge> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db
      .insert(dailyChallenges)
      .values(challenge)
      .onConflictDoUpdate({
        target: [dailyChallenges.userId, dailyChallenges.date], // Assuming composite unique constraint logic or ID usage
        set: { ...challenge }
      })
      .returning();
    return row;
  }

  async getLeaderboard(limit: number = 10): Promise<{ user: User; progress: UserProgress }[]> {
    if (!db) return [];
    return await db
      .select({
        user: users,
        progress: userProgress
      })
      .from(userProgress)
      .innerJoin(users, eq(userProgress.userId, users.id))
      .orderBy(desc(userProgress.totalPoints))
      .limit(limit);
  }

  // Adult Learning Center Methods
  async getLearningProgress(userId: number): Promise<LearningProgress | undefined> {
    if (!db) return undefined;
    const [row] = await db.select().from(learningProgress).where(eq(learningProgress.userId, userId));
    return row || undefined;
  }

  async upsertLearningProgress(progress: InsertLearningProgress): Promise<LearningProgress> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db
      .insert(learningProgress)
      .values({ ...progress, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: learningProgress.userId,
        set: { ...progress, updatedAt: new Date() },
      })
      .returning();
    return row;
  }

  async getVocabProgress(userId: number): Promise<VocabProgress[]> {
    if (!db) return [];
    return await db
      .select()
      .from(vocabProgress)
      .where(eq(vocabProgress.userId, userId))
      .orderBy(desc(vocabProgress.updatedAt));
  }

  async upsertVocabProgress(progress: InsertVocabProgress): Promise<VocabProgress> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db
      .insert(vocabProgress)
      .values({ ...progress, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [vocabProgress.userId, vocabProgress.wordId],
        set: { ...progress, updatedAt: new Date() },
      })
      .returning();
    return row;
  }

  async updateUser(id: number, fields: Partial<User>): Promise<User> {
    if (!db) throw new Error("Database not initialized");
    const [row] = await db
      .update(users)
      .set(fields)
      .where(eq(users.id, id))
      .returning();
    if (!row) throw new Error("User not found");
    return row;
  }
}

export class MemStorage implements IStorage {
  private users: User[] = [];
  private bookmarks: Bookmark[] = [];
  private readingPositions: ReadingPosition[] = [];
  private userPreferences: UserPreferences[] = [];
  private books: Book[] = [];
  private qnaSessions: QnaSession[] = [];
  private qnaQuestions: QnaQuestion[] = [];
  private recitationAttempts: RecitationAttempt[] = [];
  private userProgress: UserProgress[] = [];
  private quizResults: QuizResult[] = [];
  private dailyChallenges: DailyChallenge[] = [];
  private learningProgressRows: LearningProgress[] = [];
  private vocabProgressRows: VocabProgress[] = [];

  private idCounter = {
    users: 1,
    bookmarks: 1,
    readingPositions: 1,
    userPreferences: 1,
    books: 1,
    qnaSessions: 1,
    qnaQuestions: 1,
    recitationAttempts: 1,
    userProgress: 1,
    quizResults: 1,
    dailyChallenges: 1,
    learningProgress: 1,
    vocabProgress: 1
  };

  constructor() {
    // Seed some initial data if needed
  }

  async getUser(id: number): Promise<User | undefined> {
    return this.users.find(u => u.id === id);
  }

  async getUserBySessionId(sessionId: string): Promise<User | undefined> {
    return this.users.find(u => u.sessionId === sessionId);
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const user: User = {
      ...insertUser,
      id: this.idCounter.users++,
      displayName: insertUser.displayName ?? null,
      createdAt: new Date()
    };
    this.users.push(user);
    return user;
  }

  async getBookmarks(userId: number): Promise<Bookmark[]> {
    return this.bookmarks
      .filter(b => b.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async createBookmark(bookmark: InsertBookmark): Promise<Bookmark> {
    const newBookmark: Bookmark = {
      ...bookmark,
      id: this.idCounter.bookmarks++,
      createdAt: new Date()
    };
    this.bookmarks.push(newBookmark);
    return newBookmark;
  }

  async deleteBookmark(id: number, userId: number): Promise<void> {
    this.bookmarks = this.bookmarks.filter(b => !(b.id === id && b.userId === userId));
  }

  async checkBookmarkExists(userId: number, surahNumber: number, ayahNumber: number): Promise<boolean> {
    return this.bookmarks.some(b => 
      b.userId === userId && 
      b.surahNumber === surahNumber && 
      b.ayahNumber === ayahNumber
    );
  }

  async getReadingPosition(userId: number): Promise<ReadingPosition | undefined> {
    return this.readingPositions.find(p => p.userId === userId);
  }

  async upsertReadingPosition(position: InsertReadingPosition): Promise<ReadingPosition> {
    const existingIndex = this.readingPositions.findIndex(p => p.userId === position.userId);
    if (existingIndex >= 0) {
      const updated: ReadingPosition = {
        ...this.readingPositions[existingIndex],
        ...position,
        updatedAt: new Date()
      };
      this.readingPositions[existingIndex] = updated;
      return updated;
    } else {
      const newPos: ReadingPosition = {
        ...position,
        id: this.idCounter.readingPositions++,
        updatedAt: new Date()
      };
      this.readingPositions.push(newPos);
      return newPos;
    }
  }

  async getUserPreferences(userId: number): Promise<UserPreferences | undefined> {
    return this.userPreferences.find(p => p.userId === userId);
  }

  async upsertUserPreferences(preferences: InsertUserPreferences): Promise<UserPreferences> {
    const existingIndex = this.userPreferences.findIndex(p => p.userId === preferences.userId);
    if (existingIndex >= 0) {
      const updated: UserPreferences = {
        ...this.userPreferences[existingIndex],
        ...preferences,
        updatedAt: new Date()
      };
      this.userPreferences[existingIndex] = updated;
      return updated;
    } else {
      const newPrefs: UserPreferences = {
        ...preferences,
        id: this.idCounter.userPreferences++,
        reciterIdentifier: preferences.reciterIdentifier ?? "ar.alafasy",
        theme: preferences.theme ?? "light",
        updatedAt: new Date()
      };
      this.userPreferences.push(newPrefs);
      return newPrefs;
    }
  }

  async getAllBooks(): Promise<Book[]> {
    return [...this.books].sort((a, b) => {
        const timeA = a.uploadedAt ? a.uploadedAt.getTime() : 0;
        const timeB = b.uploadedAt ? b.uploadedAt.getTime() : 0;
        return timeB - timeA;
    });
  }

  async createBook(book: BookInsert): Promise<Book> {
    const newBook: Book = {
      ...book,
      id: this.idCounter.books++,
      uploadedAt: new Date(),
      description: book.description || null,
      pdfUrl: book.pdfUrl || null
    };
    this.books.push(newBook);
    return newBook;
  }

  async getQnaSessions(): Promise<QnaSession[]> {
    return [...this.qnaSessions].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async createQnaSession(session: InsertQnaSession): Promise<QnaSession> {
    const newSession: QnaSession = {
      ...session,
      id: this.idCounter.qnaSessions++,
      startsAt: new Date(session.startsAt),
      endsAt: new Date(session.endsAt)
    };
    this.qnaSessions.push(newSession);
    return newSession;
  }

  async listQnaQuestions(sessionId: number): Promise<QnaQuestion[]> {
    return this.qnaQuestions
      .filter(q => q.sessionId === sessionId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async createQnaQuestion(q: InsertQnaQuestion): Promise<QnaQuestion> {
    const newQ: QnaQuestion = {
      ...q,
      id: this.idCounter.qnaQuestions++,
      createdAt: new Date(),
      answered: false,
      hidden: false,
      answer: q.answer || null
    };
    this.qnaQuestions.push(newQ);
    return newQ;
  }

  async moderateQnaQuestion(id: number, fields: Partial<Pick<QnaQuestion, 'answered' | 'hidden' | 'answer'>>): Promise<QnaQuestion | undefined> {
    const index = this.qnaQuestions.findIndex(q => q.id === id);
    if (index === -1) return undefined;
    
    this.qnaQuestions[index] = {
      ...this.qnaQuestions[index],
      ...fields
    };
    return this.qnaQuestions[index];
  }

  // Kids Learning Methods
  async createRecitationAttempt(attempt: InsertRecitationAttempt): Promise<RecitationAttempt> {
    const newAttempt: RecitationAttempt = {
      ...attempt,
      id: this.idCounter.recitationAttempts++,
      recordingUrl: attempt.recordingUrl || null,
      mistakes: attempt.mistakes || null,
      date: new Date()
    };
    this.recitationAttempts.push(newAttempt);
    return newAttempt;
  }

  async getRecitationAttempts(userId: number, surahNumber?: number): Promise<RecitationAttempt[]> {
    let attempts = this.recitationAttempts.filter(a => a.userId === userId);
    if (surahNumber) {
      attempts = attempts.filter(a => a.surahNumber === surahNumber);
    }
    return attempts.sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  async getUserProgress(userId: number): Promise<UserProgress | undefined> {
    return this.userProgress.find(p => p.userId === userId);
  }

  async updateUserProgress(progress: InsertUserProgress): Promise<UserProgress> {
    const existingIndex = this.userProgress.findIndex(p => p.userId === progress.userId);
    if (existingIndex >= 0) {
      const updated: UserProgress = {
        ...this.userProgress[existingIndex],
        ...progress,
        lastPracticeDate: progress.lastPracticeDate || this.userProgress[existingIndex].lastPracticeDate
      };
      this.userProgress[existingIndex] = updated;
      return updated;
    } else {
      const newProgress: UserProgress = {
        ...progress,
        id: this.idCounter.userProgress++,
        lastPracticeDate: progress.lastPracticeDate || null,
        totalPoints: progress.totalPoints || 0,
        stars: progress.stars || 0,
        streakDays: progress.streakDays || 0,
        badges: progress.badges || null,
        surahsCompleted: progress.surahsCompleted || null
      };
      this.userProgress.push(newProgress);
      return newProgress;
    }
  }

  async createQuizResult(result: InsertQuizResult): Promise<QuizResult> {
    const newResult: QuizResult = {
      ...result,
      id: this.idCounter.quizResults++,
      date: new Date()
    };
    this.quizResults.push(newResult);
    return newResult;
  }

  async getQuizResults(userId: number): Promise<QuizResult[]> {
    return this.quizResults
      .filter(r => r.userId === userId)
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  async getDailyChallenge(userId: number, date: Date): Promise<DailyChallenge | undefined> {
    // Simple date comparison for in-memory
    const dateStr = date.toDateString();
    return this.dailyChallenges.find(c => 
      c.userId === userId && 
      c.date.toDateString() === dateStr
    );
  }

  async updateDailyChallenge(challenge: InsertDailyChallenge): Promise<DailyChallenge> {
    const dateStr = new Date(challenge.date).toDateString();
    const existingIndex = this.dailyChallenges.findIndex(c => 
      c.userId === challenge.userId && 
      c.date.toDateString() === dateStr
    );

    if (existingIndex >= 0) {
      const updated: DailyChallenge = {
        ...this.dailyChallenges[existingIndex],
        ...challenge,
        date: new Date(challenge.date) // ensure it's a Date object
      };
      this.dailyChallenges[existingIndex] = updated;
      return updated;
    } else {
      const newChallenge: DailyChallenge = {
        ...challenge,
        id: this.idCounter.dailyChallenges++,
        date: new Date(challenge.date),
        completed: challenge.completed || false,
        tasks: challenge.tasks || null
      };
      this.dailyChallenges.push(newChallenge);
      return newChallenge;
    }
  }

  // Adult Learning Center Methods
  async getLearningProgress(userId: number): Promise<LearningProgress | undefined> {
    return this.learningProgressRows.find(p => p.userId === userId);
  }

  async upsertLearningProgress(progress: InsertLearningProgress): Promise<LearningProgress> {
    const existingIndex = this.learningProgressRows.findIndex(p => p.userId === progress.userId);
    if (existingIndex >= 0) {
      const updated: LearningProgress = {
        ...this.learningProgressRows[existingIndex],
        ...progress,
        updatedAt: new Date()
      };
      this.learningProgressRows[existingIndex] = updated;
      return updated;
    }
    const newRow: LearningProgress = {
      ...progress,
      id: this.idCounter.learningProgress++,
      totalPoints: progress.totalPoints ?? 0,
      streakDays: progress.streakDays ?? 0,
      lastActiveDay: progress.lastActiveDay ?? null,
      badges: progress.badges ?? null,
      taskDay: progress.taskDay ?? null,
      tasks: progress.tasks ?? null,
      updatedAt: new Date()
    };
    this.learningProgressRows.push(newRow);
    return newRow;
  }

  async getVocabProgress(userId: number): Promise<VocabProgress[]> {
    return this.vocabProgressRows
      .filter(v => v.userId === userId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async upsertVocabProgress(progress: InsertVocabProgress): Promise<VocabProgress> {
    const existingIndex = this.vocabProgressRows.findIndex(
      v => v.userId === progress.userId && v.wordId === progress.wordId
    );
    if (existingIndex >= 0) {
      const updated: VocabProgress = {
        ...this.vocabProgressRows[existingIndex],
        ...progress,
        updatedAt: new Date()
      };
      this.vocabProgressRows[existingIndex] = updated;
      return updated;
    }
    const newRow: VocabProgress = {
      ...progress,
      id: this.idCounter.vocabProgress++,
      repetitions: progress.repetitions ?? 0,
      intervalDays: progress.intervalDays ?? 0,
      lapses: progress.lapses ?? 0,
      reviewedCount: progress.reviewedCount ?? 0,
      dueAt: progress.dueAt ?? null,
      updatedAt: new Date()
    };
    this.vocabProgressRows.push(newRow);
    return newRow;
  }

  async updateUser(id: number, fields: Partial<User>): Promise<User> {
    const index = this.users.findIndex(u => u.id === id);
    if (index === -1) throw new Error("User not found");
    const updated = { ...this.users[index], ...fields };
    this.users[index] = updated;
    return updated;
  }

  async getLeaderboard(limit: number = 10): Promise<{ user: User; progress: UserProgress }[]> {
    return this.userProgress
      .sort((a, b) => b.totalPoints - a.totalPoints)
      .slice(0, limit)
      .map(progress => {
        const user = this.users.find(u => u.id === progress.userId);
        if (!user) return null;
        return { user, progress };
      })
      .filter((item): item is { user: User; progress: UserProgress } => item !== null);
  }
}

export const storage = new DatabaseStorage();
