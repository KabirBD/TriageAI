# Security Policy

## Supported Versions

We currently provide security updates for the following versions:

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |

## Reporting a Vulnerability

If you discover a security vulnerability in TriageAI, please report it responsibly:

1. **Do NOT** open a public GitHub issue for security vulnerabilities
2. Email the maintainers or use GitHub's private security advisory feature
3. Include:
   - Description of the vulnerability
   - Steps to reproduce
   - Potential impact
   - Suggested fix (if any)

We will respond within 48 hours and work with you to address the issue.

## Security Best Practices

When deploying TriageAI:

- **Never commit** `.env` files or credentials to version control
- Change default `JWT_SECRET` in production
- Use strong, unique database passwords
- Enable HTTPS/SSL for production deployments
- Keep dependencies updated (`npm audit`, `pip check`)
- Restrict database access to localhost or specific IPs
- Use environment-specific API keys (separate dev/prod)
- Enable rate limiting in production
- Regularly backup your database
- Review and restrict CORS origins in production
