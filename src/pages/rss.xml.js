import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';


export async function GET(context) {
  const blog = await getCollection('blog');
  return rss({
    title: 'Carlos Lorenzo | Biomedical Engineer',
    description: 'Building things where healthcare meets physics, hardware and software. From signal to decision.',
    site: context.site || 'https://carloslorenzo.dev/',
    items: blog.map((post) => ({
      title: post.data.title,
      pubDate: post.data.date,
      description: post.data.description,
      link: `/blog/${post.id}/`,
    })),
    customData: `<language>en-uk</language>`,
  });
}
