// Kopieret fra age-of-stjaer @ 5732eca
using Tog.Web;
using Microsoft.Net.Http.Headers;

// Værten leverer kun klienten. Spillet ligger på https://stjaerspillet.dk/spil/tog/, og Coolify fjerner /spil/tog, før
// værten ser adressen. Klienten henter sine filer under /spil/tog/ (vite.config.ts), så værten skærer selv stien af
// (PathBase i appsettings.json), når den ikke er fjernet: lokalt, i Docker og i browsertesten.
// Data (baner) ligger i portalen via /api/v1/indhold, og login ejes af portalen.
// Portalens login-cookie sendes også hertil (fælles overdomæne), så værten må aldrig logge cookies eller
// request-headers: ingen HttpLogging, og Microsoft.AspNetCore logger kun advarsler (appsettings.json).
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);

var app = builder.Build();
app.UseStiBase(app.Configuration["PathBase"]);
app.UseSecurityHeaders();
app.UseResponseCompression();
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        // Vite giver filerne i assets/ et hash i navnet, så de må caches for evigt. Resten tjekkes hver gang.
        var path = ctx.Context.Request.Path;
        ctx.Context.Response.Headers[HeaderNames.CacheControl] =
            path.StartsWithSegments("/assets") ? "public, max-age=31536000, immutable" : "no-cache";
    },
});

app.MapGet("/healthz", () => Results.Ok(new { status = "ok" }));
app.MapFallbackToFile("index.html", new StaticFileOptions
{
    OnPrepareResponse = ctx => ctx.Context.Response.Headers[HeaderNames.CacheControl] = "no-cache",
});

app.Run();

public partial class Program;
