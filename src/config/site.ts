// Footer links. Replace the URLs with your own; leave a value empty ("") to hide that link.
export const site = {
  name: "Neat Planner",
  links: {
    contact: "mailto:hello@example.com",
    github: "https://github.com/indrajitsahu/neat-planner",
    linkedin: "https://www.linkedin.com/",
    twitter: "https://x.com/",
    instagram: "https://www.instagram.com/",
  },
};

export const SOCIAL_LABELS: Record<keyof typeof site.links, string> = {
  contact: "Contact",
  github: "GitHub",
  linkedin: "LinkedIn",
  twitter: "Twitter / X",
  instagram: "Instagram",
};
