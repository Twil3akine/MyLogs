export interface MarkdownHeading {
  depth: number;
  slug: string;
  text: string;
}

export interface PostListItem {
  title: string;
  description: string;
  date: Date;
  tags: string[];
  href: string;
}

export type PostBasePath = "/article" | "/blog" | "/en/article" | "/en/blog";

export type PostLocale = "ja" | "en";

interface PostLike {
  id: string;
  filePath?: string;
  data: {
    title: string;
    description: string;
    date: Date;
    draft?: boolean;
    hidden?: boolean;
    tags: string[];
  };
}

export function getVisibleHeadings(headings: MarkdownHeading[]) {
  return headings.filter((heading) => heading.depth >= 2 && heading.depth <= 4);
}

export function getSlugPath(id: string) {
  return id.replace(/\/index$/, "");
}

export function getPostLocale(post: PostLike): PostLocale {
  const directoryLocale = post.filePath?.match(/(?:^|\/)(ja|en)\//)?.[1];

  if (directoryLocale === "ja" || directoryLocale === "en") {
    return directoryLocale;
  }

  if (post.filePath?.match(/\.en\.mdx?$/)) {
    return "en";
  }

  return "ja";
}

export function getLocalizedSlugPath(post: PostLike) {
  const slug = getSlugPath(post.id);
  const directorySlug = slug.replace(/^(ja|en)\//, "");

  if (directorySlug !== slug) {
    return directorySlug;
  }

  const suffix = post.filePath?.match(/\.(ja|en)\.mdx?$/)?.[1];

  return suffix ? slug.replace(new RegExp(`${suffix}$`), "") : slug;
}

export function isPostLocale(post: PostLike, locale: PostLocale) {
  return getPostLocale(post) === locale;
}

export function hasPostTranslation(posts: PostLike[], post: PostLike) {
  const locale = getPostLocale(post);
  const slug = getLocalizedSlugPath(post);

  return posts.some(
    (candidate) =>
      getPostLocale(candidate) !== locale && getLocalizedSlugPath(candidate) === slug,
  );
}

export function isPublishedPost(post: PostLike) {
  return import.meta.env.DEV || !post.data.draft;
}

export function isListedPost(post: PostLike) {
  return !post.data.draft && !post.data.hidden;
}

export function sortPostsByDateDesc<T extends PostLike>(posts: T[]) {
  return [...posts].sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export function toPostListItem(
  post: PostLike,
  basePath: PostBasePath,
): PostListItem {
  return {
    title: post.data.title,
    description: post.data.description,
    date: post.data.date,
    tags: post.data.tags,
    href: `${basePath}/${getLocalizedSlugPath(post)}/`,
  };
}

export function getRelatedPosts(
  posts: PostLike[],
  currentPost: PostLike,
  basePath: PostBasePath,
  limit = 3,
): PostListItem[] {
  const currentTags = new Set(
    currentPost.data.tags.map((tag) => tag.toLowerCase()),
  );
  if (currentTags.size === 0) return [];

  const currentSlug = getLocalizedSlugPath(currentPost);

  return posts
    .filter(
      (candidate) =>
        isListedPost(candidate) &&
        getLocalizedSlugPath(candidate) !== currentSlug,
    )
    .map((candidate) => {
      const shared = candidate.data.tags.reduce(
        (count, tag) => count + (currentTags.has(tag.toLowerCase()) ? 1 : 0),
        0,
      );
      return { candidate, shared };
    })
    .filter((entry) => entry.shared > 0)
    .sort((a, b) => {
      if (b.shared !== a.shared) return b.shared - a.shared;
      return b.candidate.data.date.getTime() - a.candidate.data.date.getTime();
    })
    .slice(0, limit)
    .map(({ candidate }) => toPostListItem(candidate, basePath));
}
