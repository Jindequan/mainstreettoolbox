export const design = 100;
export const deployment = 50;

export const annual = 100;
export const email = 'feedback@mainstreettoolbox.com';

export function inquiry(subject: string, message: string) {
  const query = new URLSearchParams({ subject, body: 'Hi! ' + message });
  return 'mailto:' + email + '?' + query.toString().replaceAll('+', '%20');
}

export const options = [
  {
    id: 'files',
    name: 'I’ll publish it myself',
    summary: 'Self-publish',
    description: 'We’ll include a step-by-step publishing guide.',
    extra: 0,
    message: 'I’d like a website with the source files. I’ll publish it myself.',
  },
  {
    id: 'deploy',
    name: 'Launch on my domain and server',
    summary: 'Launch',
    description: 'We’ll connect them, publish your page and test the live link.',
    extra: deployment,
    message: 'I have my own domain and server. Please launch my new site there.',
  },
  {
    id: 'annual',
    name: 'Rent a domain and server',
    summary: 'Year 1',
    description: `We provide both for one year and launch your site. Renew manually for $${annual}/year.`,
    extra: annual,
    message: 'I’d like you to handle the launch and provide both the domain and server for a year. My preferred web address is …',
  },
];
