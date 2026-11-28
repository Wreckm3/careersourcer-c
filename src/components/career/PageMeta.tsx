import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE_NAME = "CareerSourcer";
const SITE_ORIGIN = "https://www.careersourcer.co.ke";
const DEFAULT_DESCRIPTION =
  "Explore technology, business and creative skills. Follow practical lessons, build projects and keep track of what you learn. Start free.";

interface PageMetaProps {
  title: string;
  description?: string;
}

function setMeta(selector: string, attribute: "content" | "href", value: string) {
  const element = document.head.querySelector(selector);
  if (element) element.setAttribute(attribute, value);
}

export function PageMeta({ title, description = DEFAULT_DESCRIPTION }: PageMetaProps) {
  const { pathname } = useLocation();
  useEffect(() => {
    const fullTitle = title === SITE_NAME ? `${SITE_NAME} | Learn practical career skills` : `${title} | ${SITE_NAME}`;
    // Canonicals identify the page, never a transient query string or fragment.
    const url = `${SITE_ORIGIN}${pathname}`;

    document.title = fullTitle;
    setMeta('meta[name="description"]', "content", description);
    setMeta('meta[property="og:title"]', "content", fullTitle);
    setMeta('meta[property="og:description"]', "content", description);
    setMeta('meta[property="og:url"]', "content", url);
    setMeta('meta[name="twitter:title"]', "content", fullTitle);
    setMeta('meta[name="twitter:description"]', "content", description);
    setMeta('link[rel="canonical"]', "href", url);
  }, [title, description, pathname]);

  return null;
}
