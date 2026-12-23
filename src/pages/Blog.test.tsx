import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BlogPostMeta } from "@/types/blog";

/**
 * 21 posts, newest first: "Post 1" is the featured card, which leaves 20 for the
 * grid. The last five are in "Guides" and the rest are in "Company".
 */
vi.mock("@/lib/blogContent", () => {
  const postMetas = Array.from({ length: 21 }, (_, index): BlogPostMeta => {
    const number = index + 1;
    return {
      slug: `post-${number}`,
      id: `post-${number}`,
      title: `Post ${number}`,
      description: "",
      excerpt: number === 3 ? "How egress fees work" : "Any excerpt",
      date: new Date(Date.UTC(2026, 10, 30 - number)).toISOString(),
      tags: [number > 16 ? "Guides" : "Company"],
      draft: false,
    };
  });
  return {
    postMetas,
    loadPostHtml: async (): Promise<string | undefined> => undefined,
    getLoadedPostHtml: (): string | undefined => undefined,
  };
});

const { default: Blog } = await import("./Blog");

const shownPosts = () => screen.queryAllByRole("heading", { name: /^Post \d+$/ }).map((heading) => heading.textContent);
const posts = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, index) => `Post ${first + index}`);
const searchFor = (value: string) => fireEvent.change(screen.getByLabelText("Search posts"), { target: { value } });
const chooseCategory = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const loadMore = () => fireEvent.click(screen.getByRole("button", { name: /^Load more/ }));

describe("Blog index", () => {
  beforeEach(() => {
    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Blog />
      </MemoryRouter>
    );
  });

  it("starts with the featured post and the first 12 grid posts", () => {
    expect(shownPosts()).toEqual(posts(1, 13));
  });

  it("adds six posts each time Load more is pressed", () => {
    loadMore();
    expect(shownPosts()).toEqual(posts(1, 19));
  });

  it("removes Load more once every post is shown", () => {
    loadMore();
    loadMore();
    expect(shownPosts()).toEqual(posts(1, 21));
    expect(screen.queryByRole("button", { name: /^Load more/ })).toBeNull();
  });

  it("shows only the chosen category's posts", () => {
    chooseCategory("Guides");
    expect(shownPosts()).toEqual(posts(17, 21));
  });

  it("marks the chosen category as pressed", () => {
    chooseCategory("Guides");
    expect(screen.getByRole("button", { name: "Guides" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
  });

  it("brings every category back when All is chosen", () => {
    chooseCategory("Guides");
    chooseCategory("All");
    expect(shownPosts()).toEqual(posts(1, 13));
  });

  it("returns to the first batch when the category changes", () => {
    loadMore();
    chooseCategory("Company");
    expect(shownPosts()).toEqual(posts(1, 12));
  });

  it("returns to the first batch when the search changes", () => {
    loadMore();
    searchFor("post");
    expect(shownPosts()).toEqual(posts(1, 12));
  });

  it("finds posts by their excerpt", () => {
    searchFor("egress");
    expect(shownPosts()).toEqual(["Post 3"]);
  });

  it("searches within the chosen category", () => {
    chooseCategory("Guides");
    searchFor("egress");
    expect(shownPosts()).toEqual([]);
    expect(screen.getByRole("heading", { name: "No matching articles" })).toBeInTheDocument();
  });

  it("shows every post again when the search is cleared", () => {
    searchFor("egress");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(shownPosts()).toEqual(posts(1, 13));
  });

  it("announces how many posts match", () => {
    searchFor("egress");
    expect(screen.getByRole("status")).toHaveTextContent(/^1 post$/);
  });

  it("announces every match, including posts still behind Load more", () => {
    chooseCategory("Company");
    expect(screen.getByRole("status")).toHaveTextContent(/^16 posts$/);
  });
});
