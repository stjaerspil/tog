// Kopieret fra age-of-stjaer @ 5732eca
namespace Tog.Web;

/// <summary>
/// Sikkerhedsheaders på alle svar. CSP'en følger portalens spec: spillet må kun hente scripts fra sig selv
/// og portalens SDK, og kun tale med portalen. Ingen inline scripts eller style-attributter.
/// </summary>
public static class SecurityHeaders
{
    public const string Portal = "https://stjaerspillet.dk";

    public const string ContentSecurityPolicy =
        "default-src 'self'; " +
        $"script-src 'self' {Portal}; " +
        $"connect-src 'self' {Portal}; " +
        $"img-src 'self' data: blob: {Portal}; " +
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
