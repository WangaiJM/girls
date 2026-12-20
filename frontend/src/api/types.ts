// Shapes of the data the backend sends back.

export type Audience = "public" | "staff" | "student" | "parent";

export type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: Audience[];
  pinned: boolean;
  publishAt: string;
  expiresAt?: string;
  authorId: string;
  authorName?: string;
  emailedCount: number;
  emailedAt?: string;
  createdAt: string;
};

export type ContactMessage = {
  _id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  isRead: boolean;
  isSpam: boolean; // spam-trap field was filled (bot, or sometimes browser autofill)
  createdAt: string;
};

export type EmailLogEntry = {
  _id: string;
  to: string;
  subject: string;
  category: string;
  status: "sent" | "logged" | "failed";
  error?: string;
  createdAt: string;
};
