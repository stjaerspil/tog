// Kopieret fra age-of-stjaer @ edc6458
namespace Tog.Web;

/// <summary>
/// Spillet kan ligge i roden af sit eget subdomæne eller under en sti på portalens domæne (fx /spil/tog/).
/// Stien skæres af, før resten af værten ser adressen, så begge dele virker med de samme filer.
/// </summary>
public static class StiBase
{
    public static WebApplication UseStiBase(this WebApplication app, string? sti)
    {
        if (string.IsNullOrWhiteSpace(sti) || sti == "/") return app;

        app.UsePathBase(sti);
        // Klientens adresser er relative, så mappen skal ende på en skråstreg: /spil/tog sendes til /spil/tog/.
        app.Use((context, next) =>
        {
            var req = context.Request;
            if (!req.PathBase.HasValue || req.Path.HasValue) return next();
            context.Response.Redirect(req.PathBase + "/" + req.QueryString, permanent: false);
            return Task.CompletedTask;
        });
        // Ruterne (fx /healthz) skal findes efter, at stien er skåret af.
        app.UseRouting();
        return app;
    }
}
