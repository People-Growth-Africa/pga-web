import { z } from 'zod';
import { ApiError } from './http.js';
import { registrationFormSaveSchema } from './registration-form.js';
import {
  EMAIL_BUTTON_STYLES,
  EMAIL_TEMPLATE_IDS,
  SECURITY_TEMPLATE_IDS,
  type EmailTemplateId,
} from './email-template-content.js';

/**
 * Server side validation is the real check. These schemas are strict, so a
 * request carrying any key that is not listed here is rejected outright, and
 * every string is trimmed and length capped before it reaches the database.
 */

const NAME_MAX = 100;
const EMAIL_MAX = 254;
const COMPANY_MAX = 150;
const FIELD_MAX = 100;
const COUNTRY_MAX = 60;
const PASSWORD_MAX = 128;
const PHONE_MAX = 40;
const ORGANISATION_MAX = 150;
const ROLE_MAX = 100;
const SUBJECT_MAX = 150;
const MESSAGE_MAX = 2000;
const TEAM_SIZE_MAX = 40;
const SERVICE_MAX = 80;
const SLOT_MAX = 20;
const EVENT_SLUG_MAX = 120;

function requiredText(max: number, label: string, message?: string): z.ZodString {
  return z
    .string()
    .trim()
    .min(1, message ?? `Enter your ${label}.`)
    .max(max, `${label.charAt(0).toUpperCase()}${label.slice(1)} must be ${max} characters or fewer.`);
}

function optionalText(max: number, label: string): z.ZodOptional<z.ZodString> {
  return z
    .string()
    .trim()
    .max(max, `${label.charAt(0).toUpperCase()}${label.slice(1)} must be ${max} characters or fewer.`)
    .optional();
}

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX, `Email must be ${EMAIL_MAX} characters or fewer.`)
  .pipe(z.email('Enter an email address in the form name@example.com.'));

const password = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(PASSWORD_MAX, `Password must be ${PASSWORD_MAX} characters or fewer.`);

const acceptedTerms = z
  .boolean()
  .refine((value) => value === true, 'Agree to the terms and privacy policy to continue.');

export const AVAILABILITY_OPTIONS = ['available_now', 'within_30_days', 'just_exploring'] as const;
export const NEED_OPTIONS = ['find_talent', 'book_consultation'] as const;

export const talentSignupSchema = z.strictObject({
  role: z.literal('talent'),
  name: requiredText(NAME_MAX, 'full name'),
  email,
  password,
  field: requiredText(FIELD_MAX, 'field', 'Enter your field or main skill.'),
  country: optionalText(COUNTRY_MAX, 'country'),
  availability: z.enum(AVAILABILITY_OPTIONS).optional(),
  acceptedTerms,
});

export const employerSignupSchema = z.strictObject({
  role: z.literal('employer'),
  name: requiredText(NAME_MAX, 'full name'),
  company: requiredText(COMPANY_MAX, 'company or organisation'),
  email,
  password,
  needs: z
    .array(z.enum(NEED_OPTIONS))
    .min(1, 'Choose at least one: find talent or book a consultation.')
    .max(NEED_OPTIONS.length),
  acceptedTerms,
});

export const signupSchema = z.discriminatedUnion('role', [
  talentSignupSchema,
  employerSignupSchema,
]);

/**
 * The two fields the talent dashboard owns, and only these two.
 *
 * Availability is the signal an employer acts on and the one thing the signup
 * form lets a talent skip, so it is editable after signup. Country rides along
 * because it is the other optional answer from signup and the dashboard already
 * prints it. Both keys are optional so a caller can change one without
 * resending the other, and at least one has to be present: an empty save is a
 * no-op the client should not be sending. `strictObject` refuses anything else,
 * so no other column can be reached from a request.
 *
 * An empty country is accepted on purpose: it is how a talent clears an answer
 * they no longer want on their profile.
 */
export const talentProfileSchema = z
  .strictObject({
    availability: z.enum(AVAILABILITY_OPTIONS).optional(),
    country: optionalText(COUNTRY_MAX, 'country'),
  })
  .refine((value) => value.availability !== undefined || value.country !== undefined, {
    message: 'Choose an availability or add your country.',
  });

export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.strictObject({
  email,
  password: z
    .string()
    .min(1, 'Enter your password.')
    .max(PASSWORD_MAX, `Password must be ${PASSWORD_MAX} characters or fewer.`),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.strictObject({ email });

export const resetPasswordSchema = z.strictObject({
  token: z.string().trim().min(20, 'That reset link is not valid.').max(200),
  password,
});

export const verifyEmailSchema = z.strictObject({
  token: z.string().trim().min(20, 'That verification link is not valid.').max(200),
});

const optionalPhone = optionalText(PHONE_MAX, 'phone');

const organisation = requiredText(
  ORGANISATION_MAX,
  'organisation',
  'Enter your organisation or company name.',
);

/** Slugs are chosen in src/data/events.ts, so only that shape is accepted. */
const eventSlug = z
  .string()
  .trim()
  .min(1, 'Choose an event.')
  .max(EVENT_SLUG_MAX, `Event must be ${EVENT_SLUG_MAX} characters or fewer.`)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'That event could not be found.');

export const MEETING_FORMATS = ['virtual', 'in-person'] as const;
export const ENQUIRY_SOURCES = ['consultation-modal', 'consultation-page'] as const;

/** The three public lead forms: registration, booking and written enquiry. */
export const eventRegistrationSchema = z.strictObject({
  eventSlug,
  name: requiredText(NAME_MAX, 'full name'),
  email,
  phone: optionalPhone,
  organisation,
  role: optionalText(ROLE_MAX, 'role'),
  question: optionalText(MESSAGE_MAX, 'question'),
});

export const consultationBookingSchema = z.strictObject({
  name: requiredText(NAME_MAX, 'full name'),
  email,
  phone: optionalPhone,
  organisation,
  teamSize: optionalText(TEAM_SIZE_MAX, 'team size'),
  service: optionalText(SERVICE_MAX, 'service'),
  meetingFormat: z.enum(MEETING_FORMATS),
  // A calendar day, not a timestamp: the slot carries the time.
  preferredDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date for the consultation.'),
  preferredSlot: z
    .string()
    .trim()
    .min(1, 'Choose a time.')
    .max(SLOT_MAX, 'That time is not available.'),
  notes: optionalText(MESSAGE_MAX, 'notes'),
});

export const enquirySchema = z.strictObject({
  name: requiredText(NAME_MAX, 'full name'),
  email,
  phone: optionalPhone,
  subject: requiredText(SUBJECT_MAX, 'subject'),
  message: requiredText(MESSAGE_MAX, 'message', 'Tell us how we can help.'),
  source: z.enum(ENQUIRY_SOURCES),
});

/**
 * The booking calendar offers the next fortnight, weekdays and Saturdays. A
 * request outside that is a client bug or a deliberate probe, so it is refused
 * with the same field message shape the rest of the app uses.
 */
export function assertBookableDate(value: string): void {
  const picked = new Date(`${value}T00:00:00Z`);
  const roundTrips = !Number.isNaN(picked.getTime()) && picked.toISOString().slice(0, 10) === value;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysAhead = roundTrips ? (picked.getTime() - todayUtc) / 86_400_000 : -1;

  const field = (message: string) => {
    throw new ApiError(400, 'validation_failed', message, { preferredDate: message });
  };

  if (!roundTrips || daysAhead < 0 || daysAhead > 90) {
    field('Choose a date within the next three months.');
  }
  if (picked.getUTCDay() === 0) {
    field('Our office is closed on Sundays. Choose a weekday or a Saturday.');
  }
}

export const newsletterSubscribeSchema = z.strictObject({ email });

export const newsletterConfirmSchema = z.strictObject({
  token: z.string().trim().min(20, 'That confirmation link is not valid.').max(200),
});

/**
 * Actions with no inputs still take a body check, so an unexpected key is
 * rejected instead of silently ignored.
 */
export const emptyBodySchema = z.strictObject({});

export const deleteAccountSchema = z.strictObject({
  password: z.string().min(1, 'Enter your password to confirm.').max(PASSWORD_MAX),
});

export type TalentProfileInput = z.infer<typeof talentProfileSchema>;

/**
 * Turns a schema result into either validated data or a 400 carrying the exact
 * fields at fault, so the client can point at the input instead of apologising.
 */
export function parseInput<Schema extends z.ZodType>(schema: Schema, input: unknown): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length > 0 ? issue.path.map(String).join('.') : 'form';
    if (!(key in fields)) fields[key] = issue.message;
  }

  const first = result.error.issues[0]?.message ?? 'Check the highlighted fields.';
  throw new ApiError(400, 'validation_failed', first, fields);
}

/* ── Content admin ──────────────────────────────────────────────────────── */

const SLUG_MAX = 120;
const TITLE_MAX = 160;
const EXCERPT_MAX = 400;
const BODY_MAX = 100_000;
const CATEGORY_NAME_MAX = 60;
const COVER_IMAGE_MAX = 2048;
const LINK_LABEL_MAX = 80;
const POST_ID_MAX = 40;

/**
 * Slugs are the public URL, so they are kept to lowercase words joined by
 * single hyphens: no slashes, no dots, no percent signs. That rules out a slug
 * that could escape /blog/ or /events/ into another path or read as an escape
 * sequence.
 */
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Enter a slug.')
  .max(SLUG_MAX, `Slug must be ${SLUG_MAX} characters or fewer.`)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.');

const id = z
  .string()
  .trim()
  .max(POST_ID_MAX)
  .regex(/^[0-9a-f-]+$/i, 'That record could not be found.');

/**
 * A cover this deployment stored in its own Blob store.
 *
 * An upload answers with a path rather than a URL when the store is private (see
 * api/_lib/cover-url.ts), so that path has to be accepted here or the panel could
 * not save a cover it had just uploaded itself.
 */
const OWN_COVER_PATH = /^\/api\/media\/(?:covers|speakers)\/(?:full|thumb)\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:webp|jpe?g|png)$/;

/**
 * Cover images are URLs, http(s) or one of our own media paths. A `javascript:`
 * or `data:` value here would be written into an <img src> on a public page, and
 * anything else is refused for the same reason.
 */
const coverImageUrl = z
  .string()
  .trim()
  .max(COVER_IMAGE_MAX, `Cover image URL must be ${COVER_IMAGE_MAX} characters or fewer.`)
  .refine(
    (value) => value === '' || /^https?:\/\//.test(value) || OWN_COVER_PATH.test(value),
    'Enter a full http(s) image URL.',
  )
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

const linkUrl = z
  .string()
  .trim()
  .max(COVER_IMAGE_MAX, `Link URL must be ${COVER_IMAGE_MAX} characters or fewer.`)
  .refine((value) => value === '' || /^https?:\/\//.test(value), 'Enter a full http(s) link URL.')
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

const linkLabel = z
  .string()
  .trim()
  .max(LINK_LABEL_MAX, `Link label must be ${LINK_LABEL_MAX} characters or fewer.`)
  .refine(
    (value) => value === '' || value.length > 0,
    'Give the link a label, or leave the URL empty too.',
  )
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

const POST_STATUS = ['draft', 'published', 'scheduled'] as const;
const POST_TYPES = ['blog', 'event'] as const;

export type PostTypeInput = (typeof POST_TYPES)[number];

const LOCATION_MAX = 160;

/**
 * An instant the manager picked, normalised to UTC.
 *
 * The form works in Africa/Lagos and the browser hands over an ISO string
 * already converted, so all this has to do is refuse nonsense and fix the
 * format. Storing UTC is what makes the same row print correctly for a reader
 * anywhere, and the rendering side is the only place that knows Lagos exists.
 */
const eventInstant = z
  .string()
  .trim()
  .max(40, 'That date is not valid.')
  .refine(
    (value) => value === '' || !Number.isNaN(Date.parse(value)),
    'Enter a valid date and time.',
  )
  .transform((value) => (value === '' ? null : new Date(value).toISOString()))
  .nullable()
  .optional();

/** An optional line of text: empty becomes null so the column stays clean. */
const optionalLine = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

const SPEAKER_NAME_MAX = 80;
const SPEAKER_ROLE_MAX = 80;
const SPEAKER_ORGANISATION_MAX = 120;
const SPEAKER_BIO_MAX = 280;
const MAX_SPEAKERS = 12;
const LINKEDIN_MAX = 300;

/**
 * An optional LinkedIn profile: https only, on linkedin.com, with no credentials
 * in the URL. The value is written into an href on a public page, so a
 * `javascript:` or `http:` one is refused here rather than trusted to the
 * renderer.
 */
const linkedinUrl = z
  .string()
  .trim()
  .max(LINKEDIN_MAX, `LinkedIn URL must be ${LINKEDIN_MAX} characters or fewer.`)
  .refine((value) => {
    if (value === '') return true;
    try {
      const url = new URL(value);
      return (
        url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        /^(?:[a-z0-9-]+\.)?linkedin\.com$/i.test(url.hostname)
      );
    } catch {
      return false;
    }
  }, 'Use a full https://www.linkedin.com/… URL.')
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

/**
 * One speaker, as the editor sends it.
 *
 * `id` is present only for a speaker that already exists, which is what lets the
 * server tell an edit from an add instead of replacing the whole list. Every
 * text field is trimmed and capped here; the bio is the one with a limit a
 * reader can see, and 280 is the number the counter shows.
 */
const postSpeakerSchema = z.strictObject({
  id: id.optional(),
  name: requiredText(SPEAKER_NAME_MAX, 'speaker name', "Enter the speaker's name."),
  role: optionalLine(SPEAKER_ROLE_MAX, 'Role'),
  organisation: optionalLine(SPEAKER_ORGANISATION_MAX, 'Organisation'),
  bio: optionalLine(SPEAKER_BIO_MAX, 'Bio'),
  photoUrl: coverImageUrl,
  photoThumbUrl: coverImageUrl,
  linkedinUrl,
  /** The face's position in the photo, as a percentage of each axis. */
  photoFocusX: z.number().int().min(0).max(100).default(50),
  photoFocusY: z.number().int().min(0).max(100).default(25),
});

const postFields = {
  type: z.enum(POST_TYPES),
  slug,
  title: requiredText(TITLE_MAX, 'title'),
  excerpt: z.string().trim().max(EXCERPT_MAX, `Excerpt must be ${EXCERPT_MAX} characters or fewer.`),
  body: z.string().max(BODY_MAX, `Body must be ${BODY_MAX} characters or fewer.`),
  /** Required for a blog post, absent from an event. */
  categoryId: id.nullable().optional(),
  coverImageUrl,
  coverImageThumbUrl: coverImageUrl,
  linkLabel,
  linkUrl,
  eventStart: eventInstant,
  eventEnd: eventInstant,
  locationText: optionalLine(LOCATION_MAX, 'Location'),
  isOnline: z.boolean().optional(),
  registrationUrl: linkUrl,
  registrationIntro: optionalLine(500, 'Registration intro'),
  registrationButtonLabel: optionalLine(60, 'Button label'),
  registrationForm: registrationFormSaveSchema.nullable().optional(),
  status: z.enum(POST_STATUS),
  publishAt: eventInstant,
  /** Whether the public page shows the speakers section. */
  showSpeakers: z.boolean().optional(),
  speakers: z
    .array(postSpeakerSchema)
    .max(MAX_SPEAKERS, `A post can have ${MAX_SPEAKERS} speakers or fewer.`)
    .optional(),
  /** Deprecated UI flag tolerated for backwards-compatibility with cached client bundles */
  generateMeetLink: z.boolean().optional(),
};

type PostValues = {
  type: PostTypeInput;
  status: (typeof POST_STATUS)[number];
  publishAt?: string | null;
  categoryId?: string | null;
  eventStart?: string | null;
  eventEnd?: string | null;
  locationText?: string | null;
  isOnline?: boolean;
};

/**
 * The rules that only make sense across two fields.
 *
 * These are here rather than in the handler so a bad request is answered with a
 * message under the field that caused it, the same shape every other endpoint
 * returns, instead of a 500 from a database constraint the manager cannot read.
 * The database enforces the same rules as a backstop.
 */
function checkPostType(value: PostValues, ctx: z.RefinementCtx): void {
  if (value.status === 'scheduled' && !value.publishAt) {
    ctx.addIssue({ code: 'custom', path: ['publishAt'], message: 'Choose when this should publish.' });
  }
  if (value.status === 'scheduled' && value.publishAt && Date.parse(value.publishAt) <= Date.now()) {
    ctx.addIssue({ code: 'custom', path: ['publishAt'], message: 'Choose a time in the future.' });
  }
  if (value.status !== 'scheduled' && value.publishAt) {
    ctx.addIssue({ code: 'custom', path: ['publishAt'], message: 'Only scheduled content can have a publish time.' });
  }
  if (value.type === 'event') {
    if (!value.eventStart) {
      ctx.addIssue({ code: 'custom', path: ['eventStart'], message: 'Enter when the event starts.' });
    } else if (value.eventEnd && value.eventEnd <= value.eventStart) {
      ctx.addIssue({ code: 'custom', path: ['eventEnd'], message: 'The end must be after the start.' });
    }
    if (!value.isOnline && !value.locationText) {
      ctx.addIssue({
        code: 'custom',
        path: ['locationText'],
        message: 'Enter a venue, or mark the event as online.',
      });
    }
    return;
  }

  if (!value.categoryId) {
    ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Choose a category.' });
  }
}

/**
 * Fields belonging to the other type are cleared, not refused.
 *
 * Switching a post from Event to Blog and back is a normal thing to do in the
 * form, and every one of those switches would otherwise fail on a leftover
 * field the manager can no longer see. Clearing is the only behaviour that
 * makes the switcher feel like one form.
 */
function normalisePost<T extends PostValues>(value: T): T {
  if (value.type === 'event') {
    return { ...value, categoryId: null, linkLabel: null, linkUrl: null, isOnline: Boolean(value.isOnline) };
  }
  return {
    ...value,
    eventStart: null,
    eventEnd: null,
    locationText: null,
    isOnline: false,
    registrationUrl: null,
    registrationIntro: null,
    registrationButtonLabel: null,
    registrationForm: null,
  };
}

export const postCreateSchema = z
  .object({ ...postFields })
  .superRefine(checkPostType)
  .transform(normalisePost);

/** The id is the one field an edit carries that a create does not. */
export const postUpdateSchema = z
  .object({ id, ...postFields })
  .superRefine(checkPostType)
  .transform(normalisePost);

export const postByIdSchema = z.strictObject({ id });
export const postRestoreSchema = z.strictObject({ action: z.literal('restore'), id });

/** The query string of the admin list. Everything optional, all values capped. */
export const postListQuerySchema = z.strictObject({
  type: z.enum(POST_TYPES).optional(),
  status: z.enum(POST_STATUS).optional(),
  categoryId: id.optional(),
  search: z.string().trim().max(120).optional(),
  deleted: z.enum(['true', 'false']).optional(),
});

export const categoryCreateSchema = z.strictObject({
  name: requiredText(CATEGORY_NAME_MAX, 'category name'),
  slug,
});

export const categoryUpdateSchema = z.strictObject({
  id,
  name: requiredText(CATEGORY_NAME_MAX, 'category name'),
  slug,
});

/**
 * `moveTo` is required by the handler when the category still has posts, and
 * refused here when it names the category being deleted - moving a category's
 * posts to itself would delete them along with it.
 */
export const categoryDeleteSchema = z
  .strictObject({
    id,
    moveTo: id.optional(),
  })
  .refine((value) => value.moveTo !== value.id, {
    message: 'Choose a different category to move these posts to.',
    path: ['moveTo'],
  });

export const notificationListQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  unreadOnly: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
});

export const notificationMutationSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('read'), id: z.string().uuid() }),
  z.strictObject({ action: z.literal('all') }),
]);

export const postStatusSchema = z.strictObject({
  id,
  status: z.enum(['draft', 'published']),
});

/**
 * Event registration, stored in its own table rather than the shared lead
 * tables: a manager filters and exports these by event, and the same address is
 * only allowed once per event.
 *
 * `website` is the honeypot. It is a real key in the schema so a bot that fills
 * every input is accepted by validation and then dropped by the handler, rather
 * than being told which field gave it away.
 */
/**
 * A registration, either against an event's editable form or - for a page
 * cached before forms existed - the fixed fields. `answers` is keyed by the id
 * of the question that asked it; the handler checks those against the form the
 * event actually carries, which is the only place the rules live.
 */
export const registrationSchema = z.strictObject({
  eventSlug,
  answers: z
    .record(
      z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, 'That question could not be found.'),
      z.union([z.string().max(5000), z.array(z.string().max(500)).max(20)]),
    )
    .optional(),
  name: optionalText(NAME_MAX, 'full name'),
  email: email.optional(),
  phone: optionalText(PHONE_MAX, 'phone'),
  organization: optionalText(ORGANISATION_MAX, 'organisation'),
  notes: optionalText(1000, 'notes'),
  website: z.string().trim().max(200).optional(),
});

export const registrationListQuerySchema = z.strictObject({
  event: eventSlug.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;
export type RegistrationListQuery = z.infer<typeof registrationListQuerySchema>;

export type PostCreateInput = z.infer<typeof postCreateSchema>;
export type PostUpdateInput = z.infer<typeof postUpdateSchema>;
export type PostListQuery = z.infer<typeof postListQuerySchema>;
export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;

/* ── Staff ──────────────────────────────────────────────────────────────── */

export const STAFF_ROLE_VALUES = [
  'admin',
  'project_manager',
  'hr_manager',
  'content_manager',
  'data_admin',
] as const;

const safeEmailLinkUrl = z
  .string()
  .trim()
  .max(500, 'Link URL must be 500 characters or fewer.')
  .refine((value) => {
    if (value.startsWith('/')) return !value.startsWith('//') && !/[\\\r\n]/.test(value);
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
      return false;
    }
  }, 'Use a same-site path or a full https:// URL.');

const safeEmailActionUrl = z
  .string()
  .trim()
  .max(500, 'Button URL must be 500 characters or fewer.')
  .refine((value) => {
    if (value.startsWith('/')) return !value.startsWith('//') && !/[\\\r\n]/.test(value);
    try {
      const url = new URL(value.replace(/\{\{email\}\}/g, 'reader@example.com'));
      if (url.username || url.password) return false;
      return url.protocol === 'https:' ||
        (url.protocol === 'mailto:' && url.pathname.includes('@') && !/[\\\r\n]/.test(value));
    } catch {
      return false;
    }
  }, 'Use a same-site path, https:// URL, or an email mailto: URL.');

export const emailTemplateContentSchema = z.strictObject({
  subject: requiredText(180, 'email subject'),
  preheader: requiredText(180, 'preheader'),
  heading: requiredText(180, 'heading'),
  paragraphs: z.array(z.string().trim().min(1).max(1000)).max(8),
  notes: z.array(z.string().trim().min(1).max(500)).max(8),
  actionLabel: z.string().trim().max(80),
  actionUrl: safeEmailActionUrl.optional(),
  links: z.array(z.strictObject({
    label: requiredText(80, 'link label'),
    url: safeEmailLinkUrl,
  })).max(5),
  buttonStyle: z.enum(EMAIL_BUTTON_STYLES),
});

export const emailTemplateSaveSchema = z.strictObject({
  id: z.enum(EMAIL_TEMPLATE_IDS),
  content: emailTemplateContentSchema,
}).superRefine((value, ctx) => {
  if (SECURITY_TEMPLATE_IDS.has(value.id as EmailTemplateId) && value.content.actionUrl !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['content', 'actionUrl'], message: 'This button destination is system-controlled.' });
  }
  if (value.id === 'lead_notification' && value.content.actionUrl && !value.content.actionUrl.toLowerCase().startsWith('mailto:')) {
    ctx.addIssue({ code: 'custom', path: ['content', 'actionUrl'], message: 'Lead notifications may only link to an email address.' });
  }
});

export const staffCreateSchema = z.strictObject({
  name: requiredText(NAME_MAX, 'full name'),
  email,
  role: z.enum(STAFF_ROLE_VALUES),
});

export const staffUpdateSchema = z.strictObject({
  id: z.string().uuid('Choose a staff account.'),
  disabled: z.boolean(),
});

/**
 * The details an edit writes. All three travel together: the dialog starts
 * from the current values, so a save always states the whole account rather
 * than a patch that could leave two fields disagreeing.
 */
export const staffEditSchema = z.strictObject({
  id: z.string().uuid('Choose a staff account.'),
  // Optional here even though an invite requires one: accounts created before
  // names were collected still need their role or address corrected.
  name: z
    .string()
    .trim()
    .max(NAME_MAX, `Full name must be ${NAME_MAX} characters or fewer.`)
    .default(''),
  email,
  role: z.enum(STAFF_ROLE_VALUES),
  isSuperAdmin: z.boolean().optional(),
});

export const staffInviteAcceptSchema = z.strictObject({
  token: z.string().trim().min(20, 'That invitation link is not valid.').max(200),
  password,
});

export const staffChangePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, 'Enter your current password.').max(PASSWORD_MAX),
  password,
});

/* ── Dashboard filters ─────────────────────────────────────────────────── */

export const DATE_VALUE = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date in the form YYYY-MM-DD.');

export const statsQuerySchema = z.strictObject({
  range: z.enum(['7', '30', '90', 'all']).default('30'),
});

export const dataQuerySchema = z.strictObject({
  type: z.enum(['registrations', 'subscriptions', 'consultations', 'users']),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  search: z.string().trim().max(120).optional(),
  from: DATE_VALUE.optional(),
  to: DATE_VALUE.optional(),
  event: eventSlug.optional(),
  // Only the account directory has a role column to filter on.
  role: z.enum(['talent', 'employer']).optional(),
  deleted: z.enum(['true', 'false']).optional(),
  status: z.enum(['new', 'contacted', 'scheduled', 'done']).optional(),
  owner: z.union([z.literal('unassigned'), z.string().uuid()]).optional(),
});

export const dataMutationSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.enum(['delete', 'restore', 'purge']),
    type: z.enum(['registrations', 'subscriptions', 'consultations']),
    id: z.string().uuid(),
  }),
  z.strictObject({
    action: z.literal('consultation_status'),
    id: z.string().uuid(),
    status: z.enum(['new', 'contacted', 'scheduled', 'done']),
  }),
  z.strictObject({
    action: z.literal('consultation_assign'),
    id: z.string().uuid(),
    assignedTo: z.string().uuid().nullable(),
  }),
  z.strictObject({
    action: z.literal('consultation_note'),
    id: z.string().uuid(),
    internalNotes: z.string().max(2000),
  }),
]);

export const auditLogQuerySchema = z.strictObject({
  from: DATE_VALUE.optional(),
  to: DATE_VALUE.optional(),
  actor: z.string().trim().max(254).optional(),
  role: z.enum(STAFF_ROLE_VALUES).optional(),
  action: z.string().trim().regex(/^[a-z][a-z0-9_.]{0,79}$/).optional(),
  entityType: z.string().trim().regex(/^[a-z][a-z0-9_]{0,39}$/).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});

export const ACCESS_REQUEST_PERMISSIONS = [
  'content.edit',
  'content.publish',
  'email_template.edit',
  'consultation.update',
  'export.data',
] as const;

const accessDuration = z.union([z.literal(7), z.literal(30), z.literal(90), z.null()]);
const accessRequestId = z.string().uuid('Choose a valid access request.');
const accessGrantId = z.string().uuid('Choose a valid permission grant.');

export const accessRequestCreateSchema = z.strictObject({
  action: z.literal('request'),
  permission: z.enum(ACCESS_REQUEST_PERMISSIONS),
  reason: requiredText(1000, 'reason'),
  requestedDuration: accessDuration,
});

export const accessRequestMutationSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('cancel'),
    requestId: accessRequestId,
  }),
  z.strictObject({
    action: z.literal('approve'),
    requestId: accessRequestId,
    duration: accessDuration,
  }),
  z.strictObject({
    action: z.literal('decline'),
    requestId: accessRequestId,
    decisionNote: requiredText(1000, 'decision note'),
  }),
  z.strictObject({
    action: z.literal('revoke'),
    grantId: accessGrantId,
  }),
]);

export const trackSchema = z.strictObject({
  hitId: z.string().uuid().optional(),
  path: z.string().trim().min(1).max(300),
  referrer: z.string().trim().max(300).optional(),
  utmSource: z.string().trim().max(80).optional(),
});

export const trafficHitSchema = z.strictObject({
  hitId: z.string().uuid(),
  signature: z.string().regex(/^[0-9a-f]{64}$/i),
  path: z.string().trim().min(1).max(300),
  referrer: z.string().trim().max(300).optional(),
  utmSource: z.string().trim().max(80).optional(),
  ip: z.string().max(100).optional(),
  userAgent: z.string().max(500).optional(),
  country: z.string().length(2).optional(),
});

export const trafficQuerySchema = z.strictObject({
  range: z.enum(['7', '30', '90', 'all']).default('30'),
  hideBots: z.enum(['true', 'false']).default('true'),
});

export const trafficBotRuleSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('create'),
    ruleType: z.enum(['user_agent', 'path']),
    pattern: z.string().trim().min(2).max(120),
    classification: z.enum(['bot', 'human']),
  }),
  z.strictObject({
    action: z.literal('delete'),
    id: z.string().uuid(),
  }),
]);

export const retentionActionSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('set_raw_traffic_days'),
    days: z.number().int().min(1).max(730),
  }),
  z.strictObject({
    action: z.literal('set_purge'),
    enabled: z.boolean(),
    confirmDefaults: z.boolean(),
  }),
  z.strictObject({ action: z.literal('dry_run') }),
  z.strictObject({
    action: z.literal('delete_person'),
    email: z.string().trim().email().max(254),
  }),
  z.strictObject({
    action: z.literal('set_legal_hold'),
    dataset: z.enum([
      'registrations',
      'event_registrations',
      'newsletter_subscribers',
      'consultation_bookings',
      'posts',
      'events',
      'users',
      'enquiries',
    ]),
    id: z.string().uuid(),
    enabled: z.boolean(),
  }),
]);

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;
export type DataQuery = z.infer<typeof dataQuerySchema>;
