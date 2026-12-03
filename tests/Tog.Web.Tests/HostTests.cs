// Kopieret fra age-of-stjaer @ 5732eca
using Xunit;
using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Tog.Web.Tests;

public sealed class HostFactory : WebApplicationFactory<Program>
{
    public string WebRoot { get; } = Directory.CreateTempSubdirectory("tog-wwwroot").FullName;

    public HostFactory()
    {
        File.WriteAllText(Path.Combine(WebRoot, "index.html"), "<!doctype html><title>Tog</title>");
        Directory.CreateDirectory(Path.Combine(WebRoot, "assets"));
        File.WriteAllText(Path.Combine(WebRoot, "assets", "main-abc123.js"), "console.log(1)");
        File.WriteAllText(Path.Combine(WebRoot, "manifest.webmanifest"), "{\"name\":\"Tog\"}");
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseWebRoot(WebRoot);
}

public sealed class HostTests(HostFactory factory) : IClassFixture<HostFactory>
{
    private readonly HttpClient _client = factory.CreateClient();
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Healthz_svarer_ok()
    {
        var res = await _client.GetAsync("/healthz", Ct);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Contains("ok", await res.Content.ReadAsStringAsync(Ct));
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/editor")]
    [InlineData("/spil/tog/")]
    [InlineData("/spil/tog/?kort=proeve")]
    public async Task Forsiden_og_ukendte_sider_giver_klienten(string path)
    {
        var res = await _client.GetAsync(path, Ct);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Contains("Tog", await res.Content.ReadAsStringAsync(Ct));
        Assert.Equal("no-cache", res.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task Manifestet_til_hjemmeskaermen_leveres_som_manifest()
    {
        var res = await _client.GetAsync("/manifest.webmanifest", Ct);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal("application/manifest+json", res.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Manglende_fil_giver_404()
    {
        var res = await _client.GetAsync("/assets/findes-ikke.js", Ct);
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task Filer_med_hash_caches_for_evigt()
    {
        var res = await _client.GetAsync("/assets/main-abc123.js", Ct);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Contains("immutable", res.Headers.CacheControl?.ToString());
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/healthz")]
    [InlineData("/findes/ikke.png")]
    public async Task Alle_svar_har_portalens_CSP(string path)
    {
        var res = await _client.GetAsync(path, Ct);
        var csp = Assert.Single(res.Headers.GetValues("Content-Security-Policy"));
        Assert.Contains("script-src 'self' https://stjaerspillet.dk;", csp);
        Assert.Contains("connect-src 'self' https://stjaerspillet.dk;", csp);
        Assert.Contains("img-src 'self' data: blob: https://stjaerspillet.dk;", csp);
        Assert.Contains("frame-ancestors 'none'", csp);
        Assert.DoesNotContain("unsafe-inline", csp);
        Assert.DoesNotContain("unsafe-eval", csp);
        Assert.Equal("nosniff", Assert.Single(res.Headers.GetValues("X-Content-Type-Options")));
    }

    // Spillet skal også virke under en sti på portalens domæne (https://stjaerspillet.dk/spil/tog/).
    [Fact]
    public async Task Under_stien_virker_healthz_filer_og_cache()
    {
        var sund = await _client.GetAsync("/spil/tog/healthz", Ct);
        Assert.Equal(HttpStatusCode.OK, sund.StatusCode);
        Assert.Contains("ok", await sund.Content.ReadAsStringAsync(Ct));

        var fil = await _client.GetAsync("/spil/tog/assets/main-abc123.js", Ct);
        Assert.Equal(HttpStatusCode.OK, fil.StatusCode);
        Assert.Contains("immutable", fil.Headers.CacheControl?.ToString());

        var manifest = await _client.GetAsync("/spil/tog/manifest.webmanifest", Ct);
        Assert.Equal("application/manifest+json", manifest.Content.Headers.ContentType?.MediaType);

        var mangler = await _client.GetAsync("/spil/tog/assets/findes-ikke.js", Ct);
        Assert.Equal(HttpStatusCode.NotFound, mangler.StatusCode);
        Assert.Single(mangler.Headers.GetValues("Content-Security-Policy"));
    }

    [Theory]
    [InlineData("/spil/tog", "/spil/tog/")]
    [InlineData("/spil/tog?kort=proeve", "/spil/tog/?kort=proeve")]
    public async Task Stien_uden_skraastreg_sendes_til_mappen(string path, string forventet)
    {
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        var res = await client.GetAsync(path, Ct);
        Assert.Equal(HttpStatusCode.Redirect, res.StatusCode);
        Assert.Equal(forventet, res.Headers.Location?.OriginalString);
    }
}
