// Kopieret fra age-of-stjaer @ 8a43aea
namespace Tog.Web;

/// <summary>
/// Sikkerhedsheaders på alle svar. CSP'en følger de fælles regler (docs/spil-regler.md i stjaerspil/mini-games): spillet ligger på
/// portalens domæne, så alt er 'self', og ingen fremmede domæner er tilladt. Ingen inline scripts eller style-attributter.
/// </summary>
public static class SecurityHeaders
{
    public const string ContentSecurityPolicy =
        "default-src 'self'; " +
        "script-src 'self'; " +
        "connect-src 'self'; " +
        "img-src 'self' data: blob:; " +
        "style-src 'self'; " +
        "media-src 'self' data: blob:; " +
        "font-src 'self'; " +
        "object-src 'none'; " +
        "base-uri 'none'; " +
        "form-action 'none'; " +
        "frame-ancestors 'none'";

    public static IApplicationBuilder UseSecurityHeaders(this IApplicationBuilder app) =>
        app.Use(async (context, next) =>
        {
            context.Response.OnStarting(() =>
            {
                var h = context.Response.Headers;
                h.ContentSecurityPolicy = ContentSecurityPolicy;
                h.XContentTypeOptions = "nosniff";
                h["Referrer-Policy"] = "strict-origin-when-cross-origin";
                h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=(), usb=()";
                h["Cross-Origin-Opener-Policy"] = "same-origin";
                return Task.CompletedTask;
            });
            await next();
        });
}
