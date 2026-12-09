using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Game.Application;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;
namespace Game.Api.Tests;

public sealed class HostGateTests
{
    [Fact]
    public async Task Start_qualifying_waits_on_every_human_team_until_they_are_final_ready()
    {
        await using var server=Server();
        var room=await Room(server);
        var gate=(await Campaign(room.Host,room.Id,room.HostDevice)).Gate!;
        Assert.Equal("start-qualifying",gate.Kind);
        Assert.False(gate.Ready);
        Assert.Equal(["team-01","team-02"],gate.WaitingOn);

        await FinalReady(room.Host,room.Weekend,room.HostDevice,"team-01");
        gate=(await Campaign(room.Host,room.Id,room.HostDevice)).Gate!;
        Assert.False(gate.Ready);
        Assert.Equal(["team-02"],gate.WaitingOn);
        Assert.Equal(HttpStatusCode.Conflict,(await room.Host.PostAsJsonAsync($"/api/campaigns/{room.Id}/start",new CampaignStartInput(Guid.NewGuid().ToString()))).StatusCode);

        await FinalReady(room.Guest,room.Weekend,room.GuestDevice,"team-02");
        gate=(await Campaign(room.Host,room.Id,room.HostDevice)).Gate!;
        Assert.True(gate.Ready);
        Assert.Empty(gate.WaitingOn);
        var started=await room.Host.PostAsJsonAsync($"/api/campaigns/{room.Id}/start",new CampaignStartInput(Guid.NewGuid().ToString()));
        Assert.True(started.IsSuccessStatusCode,await started.Content.ReadAsStringAsync());
        Assert.Equal("qualifying",(await room.Host.GetFromJsonAsync<LobbySnapshot>($"/api/lobbies/{room.Weekend}"))!.Lifecycle);
    }

    [Fact]
    public async Task Start_now_lets_AI_finish_preparation_for_waiting_teams_then_starts_qualifying()
    {
        await using var server=Server();
        var room=await Room(server);
        await FinalReady(room.Host,room.Weekend,room.HostDevice,"team-01");

        Assert.Equal(HttpStatusCode.Forbidden,(await room.Guest.PostAsJsonAsync($"/api/campaigns/{room.Id}/start",new CampaignStartInput(Guid.NewGuid().ToString(),AiFinishes:true))).StatusCode);
        var started=await room.Host.PostAsJsonAsync($"/api/campaigns/{room.Id}/start",new CampaignStartInput(Guid.NewGuid().ToString(),AiFinishes:true));
        Assert.True(started.IsSuccessStatusCode,await started.Content.ReadAsStringAsync());

        var snapshot=(await started.Content.ReadFromJsonAsync<CampaignSnapshot>())!;
        Assert.Equal("active-weekend",snapshot.Lifecycle);
        var preparation=(await room.Host.GetFromJsonAsync<PreparationPublicSnapshot>($"/api/lobbies/{room.Weekend}/preparation"))!;
        Assert.Equal("host-absent-ai",preparation.Readiness.Single(t=>t.TeamId=="team-02").Source);
        Assert.NotEqual("host-absent-ai",preparation.Readiness.Single(t=>t.TeamId=="team-01").Source);
        Assert.Equal("qualifying",(await room.Host.GetFromJsonAsync<LobbySnapshot>($"/api/lobbies/{room.Weekend}"))!.Lifecycle);
    }

    [Fact]
    public async Task Nudge_reaches_only_the_idle_players_device()
    {
        await using var server=Server();
        var room=await Room(server);
        var guestNudges=new List<JsonElement>();var hostNudges=new List<JsonElement>();
        await using var guestHub=Hub(server,room.GuestToken);guestHub.On<JsonElement>("nudge",n=>{lock(guestNudges)guestNudges.Add(n);});
        await using var hostHub=Hub(server,room.HostToken);hostHub.On<JsonElement>("nudge",n=>{lock(hostNudges)hostNudges.Add(n);});
        await guestHub.StartAsync();await hostHub.StartAsync();
        await guestHub.InvokeAsync<JsonElement>("SubscribeLobby",room.Weekend,room.GuestDevice);
        await hostHub.InvokeAsync<JsonElement>("SubscribeLobby",room.Weekend,room.HostDevice);

        Assert.Equal(HttpStatusCode.Forbidden,(await room.Guest.PostAsJsonAsync($"/api/lobbies/{room.Weekend}/nudge",new NudgeInput("team-01"))).StatusCode);
        (await room.Host.PostAsJsonAsync($"/api/lobbies/{room.Weekend}/nudge",new NudgeInput("team-02"))).EnsureSuccessStatusCode();

        for(var i=0;i<50&&guestNudges.Count==0;i++)await Task.Delay(100);
        var nudge=Assert.Single(guestNudges);
        Assert.Equal("team-02",nudge.GetProperty("teamId").GetString());
        Assert.Empty(hostNudges);
    }

    [Fact]
    public async Task Grid_holds_until_the_host_presses_lights_out()
    {
        var clock=new Clock();await using var server=Server(clock);
        var room=await Started(server);var sessions=server.Services.GetRequiredService<SessionCoordinator>();
        for(var i=0;i<40&&Qualifying(sessions,room.Weekend)!="grid-ready";i++){clock.Advance();await QualifyingBailout.FinishOpenWindow(room.Host,room.Weekend);await sessions.SweepWakeups();}
        Assert.Equal("grid-ready",Qualifying(sessions,room.Weekend));

        clock.Advance();await sessions.SweepWakeups();
        Assert.Equal("qualifying",sessions.LobbyPublic(room.Weekend).Lifecycle);
        var gate=(await Campaign(room.Guest,room.Id,room.GuestDevice)).Gate!;
        Assert.Equal("lights-out",gate.Kind);
        Assert.True(gate.Ready);

        Assert.Equal(HttpStatusCode.Forbidden,(await room.Guest.PostAsJsonAsync($"/api/lobbies/{room.Weekend}/qualifying/lights-out",new{})).StatusCode);
        var lights=await room.Host.PostAsJsonAsync($"/api/lobbies/{room.Weekend}/qualifying/lights-out",new{});
        Assert.True(lights.IsSuccessStatusCode,await lights.Content.ReadAsStringAsync());
        Assert.Equal("started",sessions.LobbyPublic(room.Weekend).Lifecycle);
        Assert.Null((await Campaign(room.Host,room.Id,room.HostDevice)).Gate);
        (await room.Host.PostAsJsonAsync($"/api/lobbies/{room.Weekend}/qualifying/lights-out",new{})).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Classification_holds_until_the_host_presses_close_round()
    {
        var clock=new Clock();await using var server=Server(clock);
        var room=await Started(server);var sessions=server.Services.GetRequiredService<SessionCoordinator>();
        for(var i=0;i<120&&!(sessions.LobbyPublic(room.Weekend).Lifecycle=="started"&&sessions.Public(room.Weekend).Lifecycle=="finished");i++)
            {clock.Advance();await QualifyingBailout.FinishOpenWindow(room.Host,room.Weekend);await sessions.SweepWakeups();}
        Assert.Equal("finished",sessions.Public(room.Weekend).Lifecycle);

        var held=await Campaign(room.Guest,room.Id,room.GuestDevice);
        Assert.Equal("event-result-committed",held.Lifecycle);
        Assert.Equal("close-round",held.Gate!.Kind);
        Assert.True(held.Gate.Ready);

        Assert.Equal(HttpStatusCode.Forbidden,(await room.Guest.PostAsJsonAsync($"/api/campaigns/{room.Id}/next/prepare",new{})).StatusCode);
        var closed=await room.Host.PostAsJsonAsync($"/api/campaigns/{room.Id}/next/prepare",new{});
        Assert.True(closed.IsSuccessStatusCode,await closed.Content.ReadAsStringAsync());
        var develop=await Campaign(room.Host,room.Id,room.HostDevice);
        Assert.NotNull(develop.NextPreparation);
        Assert.NotEqual("close-round",develop.Gate?.Kind);
    }

    private sealed record Players(HttpClient Host,HttpClient Guest,string HostToken,string GuestToken,string Id,string Weekend,string HostDevice,string GuestDevice);

    private sealed class Clock:TimeProvider {private DateTimeOffset now=DateTimeOffset.Parse("2026-10-25T00:00:00Z");public override DateTimeOffset GetUtcNow()=>now;public void Advance()=>now=now.AddHours(1);}
    private static WebApplicationFactory<Program> Server(Clock? clock=null)=>LobbyTests.Server().WithWebHostBuilder(b=>{b.UseSetting("Wakeups:Mode","manual");if(clock is not null)b.ConfigureServices(s=>s.Replace(ServiceDescriptor.Singleton<TimeProvider>(clock)));});
    private static string? Qualifying(SessionCoordinator sessions,string weekend)=>sessions.HasQualifying(weekend)?sessions.QualifyingPublic(weekend).Lifecycle:null;
    private static async Task<Players> Started(WebApplicationFactory<Program> server)
    {
        var room=await Room(server);
        await FinalReady(room.Host,room.Weekend,room.HostDevice,"team-01");await FinalReady(room.Guest,room.Weekend,room.GuestDevice,"team-02");
        (await room.Host.PostAsJsonAsync($"/api/campaigns/{room.Id}/start",new CampaignStartInput(Guid.NewGuid().ToString()))).EnsureSuccessStatusCode();
        return room;
    }

    private static async Task<Players> Room(WebApplicationFactory<Program> server)
    {
        var hostToken=await LobbyTests.Identity(false);var guestToken=await LobbyTests.Identity(false);
        var host=server.CreateClient();host.DefaultRequestHeaders.Authorization=new("Bearer",hostToken);
        var guest=server.CreateClient();guest.DefaultRequestHeaders.Authorization=new("Bearer",guestToken);
        var created=await host.PostAsJsonAsync("/api/campaigns",new CreateCampaignInput(Guid.NewGuid().ToString(),"Host",Laps:20));created.EnsureSuccessStatusCode();
        var joined=(await created.Content.ReadFromJsonAsync<CampaignJoined>())!;
        var id=joined.Campaign.CampaignId;var weekend=joined.Campaign.WeekendId;var hostDevice=joined.Weekend.Membership.DeviceId;
        var guestJoin=await guest.PostAsJsonAsync("/api/lobbies/join",new{code=joined.Weekend.Lobby.JoinCode,name="Sam"});guestJoin.EnsureSuccessStatusCode();
        var guestMembership=(await guestJoin.Content.ReadFromJsonAsync<JoinedLobby>())!.Membership;
        (await host.PostAsJsonAsync($"/api/lobbies/{weekend}/claims",new ClaimTeamInput("team-01",hostDevice))).EnsureSuccessStatusCode();
        (await guest.PostAsJsonAsync($"/api/lobbies/{weekend}/claims",new ClaimTeamInput("team-02",guestMembership.DeviceId))).EnsureSuccessStatusCode();
        (await host.PostAsJsonAsync($"/api/lobbies/{weekend}/assignments",new AssignTeamInput("team-02",guestMembership.PlayerId,null,"Private"))).EnsureSuccessStatusCode();
        (await host.PostAsJsonAsync($"/api/campaigns/{id}/prepare",new{})).EnsureSuccessStatusCode();
        return new(host,guest,hostToken,guestToken,id,weekend,hostDevice,guestMembership.DeviceId);
    }

    private static async Task<CampaignSnapshot> Campaign(HttpClient client,string id,string device)=>(await client.GetFromJsonAsync<CampaignSnapshot>($"/api/campaigns/{id}?deviceId={device}"))!;

    private static async Task FinalReady(HttpClient client,string weekend,string device,string team)
    {
        var path=$"/api/lobbies/{weekend}/preparation/teams/{team}";
        foreach(var operation in new[]{"practice","confirm"})
        {
            var own=(await client.GetFromJsonAsync<PreparationTeamSnapshot>($"{path}?deviceId={device}"))!;
            var response=await client.PostAsJsonAsync($"{path}/{operation}?deviceId={device}",new PracticeCommand(Guid.NewGuid().ToString(),own.Revision,own.AssignmentRevision));
            Assert.True(response.IsSuccessStatusCode,await response.Content.ReadAsStringAsync());
        }
    }

    private static HubConnection Hub(WebApplicationFactory<Program> server,string token)=>new HubConnectionBuilder().WithUrl("http://localhost/hubs/race",options=>
        {options.Transports=Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;options.HttpMessageHandlerFactory=_=>server.Server.CreateHandler();options.AccessTokenProvider=()=>Task.FromResult<string?>(token);}).Build();
}
